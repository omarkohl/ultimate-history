import itertools
import typing
from collections.abc import Callable
from typing import Any

import pytest

from tests.factories import PERIOD, REGION, dataset, event, person, qa
from uh.changeset import Changeset, Errors, Op, Result, apply
from uh.model import Dataset, Relation


def g(guid: str) -> dict[str, str]:
    return {"guid": guid}


def r(ref: str) -> dict[str, str]:
    return {"ref": ref}


def guids() -> Callable[[], str]:
    counter = itertools.count(1)
    return lambda: f"g{next(counter)}"


def run(ds: Dataset, *ops: dict[str, Any], dry_run: bool = False) -> Result | Errors:
    changeset = Changeset.model_validate({"ops": list(ops), "dry_run": dry_run})
    return apply(ds, changeset, guids())


def ok(ds: Dataset, *ops: dict[str, Any]) -> Result:
    result = run(ds, *ops)
    assert isinstance(result, Result), result
    return result


def fails(ds: Dataset, *ops: dict[str, Any]) -> Errors:
    result = run(ds, *ops)
    assert isinstance(result, Errors), result
    return result


def codes(errors: Errors) -> set[tuple[int, str]]:
    return {(e.op, e.code) for e in errors.errors}


def same(a: Dataset, b: Dataset) -> bool:
    return (
        {n.guid: n for n in a.notes} == {n.guid: n for n in b.notes}
        and set(a.relations) == set(b.relations)
        and a.tags == b.tags
    )


def base() -> Dataset:
    return dataset(
        person("p1", "Test Person A"),
        person("p2", "Test Person B"),
        event("e1", "Test Event A"),
        qa("q1"),
        relations=(
            Relation("p1", "p2", "old", True),
            Relation("p2", "p1", "back", False),
        ),
    )


def create_person(ref: str = "new1", **fields: str) -> dict[str, Any]:
    return {
        "op": "create_note",
        "ref": ref,
        "type": "person",
        "fields": {
            "name": "Test Person N",
            "known_for": "n",
            "date_start": "1900",
            **fields,
        },
        "tags": [PERIOD, REGION],
    }


def test_one_changeset_creates_a_note_with_relations_by_ref() -> None:
    result = ok(
        base(),
        create_person(),
        {
            "op": "set_relation",
            "source": r("new1"),
            "target": g("e1"),
            "description": "d",
        },
        {
            "op": "set_relation",
            "source": g("q1"),
            "target": r("new1"),
            "description": "",
        },
    )
    assert result.created == {"new1": "g1"}
    assert result.dataset.note("g1") is not None
    assert Relation("g1", "e1", "d", True) in result.dataset.relations
    assert Relation("q1", "g1", "", True) in result.dataset.relations
    assert result.versions["g1"] == result.dataset.version("g1")


def test_changeset_is_all_or_nothing_and_reports_every_error_with_op_index() -> None:
    errs = fails(
        base(),
        create_person(),
        {"op": "delete_relation", "source": g("p1"), "target": g("e1")},
        {
            "op": "set_relation",
            "source": g("nope"),
            "target": g("p1"),
            "description": "",
        },
        {"op": "create_note", "type": "person", "fields": {"bogus": "x"}, "tags": []},
    )
    assert codes(errs) == {
        (1, "unknown_relation"),
        (2, "unknown_note"),
        (3, "unknown_field"),
    }
    assert all(e.message for e in errs.errors)


def test_dry_run_returns_the_result_without_marking_it_final() -> None:
    result = run(base(), create_person(), dry_run=True)
    assert isinstance(result, Result)
    assert result.dry_run
    assert result.dataset.note("g1") is not None


def test_unknown_ref_and_duplicate_ref() -> None:
    errs = fails(
        base(),
        create_person("a"),
        create_person("a"),
        {"op": "delete_relation", "source": r("zzz"), "target": g("p1")},
    )
    assert codes(errs) == {(1, "duplicate_ref"), (2, "unknown_ref")}


def test_a_note_ref_needs_exactly_one_of_guid_and_ref() -> None:
    with pytest.raises(ValueError, match="guid"):
        Changeset.model_validate(
            {"ops": [{"op": "remove_picture", "note": {"guid": "a", "ref": "b"}}]}
        )


def test_version_is_required_and_checked() -> None:
    ds = base()
    update = {"op": "update_note", "note": g("p1"), "fields": {"notes": "x"}}
    assert codes(fails(ds, update)) == {(0, "version_required")}
    assert codes(fails(ds, {**update, "version": "stale"})) == {(0, "version_conflict")}
    result = ok(ds, {**update, "version": ds.version("p1")})
    note = result.dataset.note("p1")
    assert note is not None
    assert note.notes == "x"
    assert result.versions["p1"] != ds.version("p1")


def test_two_updates_of_one_note_use_the_version_from_before_the_changeset() -> None:
    ds = base()
    version = ds.version("p1")
    result = ok(
        ds,
        {
            "op": "update_note",
            "note": g("p1"),
            "version": version,
            "fields": {"notes": "x"},
        },
        {
            "op": "update_note",
            "note": g("p1"),
            "version": version,
            "tags": [REGION, PERIOD],
        },
    )
    assert result.dataset.note("p1") is not None


def test_update_changes_only_given_fields_and_replaces_tags() -> None:
    ds = base()
    result = ok(
        ds,
        {
            "op": "update_note",
            "note": g("p1"),
            "version": ds.version("p1"),
            "fields": {"known_for": "new"},
            "tags": [REGION, PERIOD, "UH::Region::Asia"],
        },
    )
    note = result.dataset.note("p1")
    assert note is not None
    assert (note.known_for, note.name) == ("new", "Test Person A")
    assert note.tags == (REGION, PERIOD, "UH::Region::Asia")
    assert codes(
        fails(
            ds,
            {
                "op": "update_note",
                "note": g("p1"),
                "version": ds.version("p1"),
                "fields": {"question": "x"},
            },
        )
    ) == {(0, "unknown_field")}


def test_new_relation_takes_a_free_star_else_is_extra() -> None:
    targets = [person(f"t{i}", f"T{i}") for i in range(6)]
    ds = dataset(person("p1", "A"), *targets)
    result = ok(
        ds,
        *[
            {
                "op": "set_relation",
                "source": g("p1"),
                "target": g(f"t{i}"),
                "description": "",
            }
            for i in range(6)
        ],
    )
    assert [x.important for x in result.relations] == [True] * 5 + [False]
    full = result.dataset
    again = fails(
        full,
        {
            "op": "set_relation",
            "source": g("p1"),
            "target": g("t5"),
            "description": "",
            "important": True,
        },
    )
    assert codes(again) == {(0, "no_free_slot")}


def test_replacing_a_relation_keeps_its_flag_unless_given() -> None:
    result = ok(
        base(),
        {
            "op": "set_relation",
            "source": g("p2"),
            "target": g("p1"),
            "description": "new",
        },
        {
            "op": "set_relation",
            "source": g("p1"),
            "target": g("p2"),
            "description": "new",
            "important": False,
        },
    )
    assert Relation("p2", "p1", "new", False) in result.dataset.relations
    assert Relation("p1", "p2", "new", False) in result.dataset.relations


def test_reverse_description_sets_the_other_direction() -> None:
    result = ok(
        base(),
        {
            "op": "set_relation",
            "source": g("p1"),
            "target": g("e1"),
            "description": "a",
            "reverse_description": "b",
        },
    )
    assert Relation("p1", "e1", "a", True) in result.dataset.relations
    assert Relation("e1", "p1", "b", True) in result.dataset.relations
    bad = fails(
        base(),
        {
            "op": "set_relation",
            "source": g("q1"),
            "target": g("p1"),
            "description": "a",
            "reverse_description": "b",
        },
    )
    assert codes(bad) == {(0, "bad_target_type")}


def relate(source: str, target: str, **extra: object) -> dict[str, Any]:
    ends = {"source": g(source), "target": g(target)}
    return {"op": "set_relation", **ends, "description": "d", **extra}


def test_a_relation_can_be_marked_one_way() -> None:
    marked = ok(base(), relate("p1", "e1", one_way=True)).dataset
    assert Relation("p1", "e1", "d", True, one_way=True) in marked.relations
    kept = ok(marked, relate("p1", "e1", description="new")).dataset
    assert Relation("p1", "e1", "new", True, one_way=True) in kept.relations
    unmarked = ok(marked, relate("p1", "e1", one_way=False)).dataset
    assert Relation("p1", "e1", "d", True) in unmarked.relations


def test_a_reverse_relation_removes_the_one_way_mark() -> None:
    marked = ok(base(), relate("p1", "e1", one_way=True)).dataset
    result = ok(marked, relate("e1", "p1"))
    assert Relation("p1", "e1", "d", True) in result.dataset.relations
    undone = apply(result.dataset, result.inverse, guids())
    assert isinstance(undone, Result)
    assert same(undone.dataset, marked)


def test_a_relation_with_a_reverse_cannot_be_one_way() -> None:
    both = ok(base(), relate("p1", "e1", reverse_description="b")).dataset
    assert codes(fails(both, relate("p1", "e1", one_way=True))) == {(0, "has_reverse")}
    asked_both = relate("p1", "e1", one_way=True, reverse_description="b")
    assert codes(fails(base(), asked_both)) == {(0, "has_reverse")}


def test_relation_rules() -> None:
    errs = fails(
        base(),
        {"op": "set_relation", "source": g("p1"), "target": g("p1"), "description": ""},
        {"op": "set_relation", "source": g("p1"), "target": g("q1"), "description": ""},
    )
    assert codes(errs) == {(0, "self_relation"), (1, "bad_target_type")}


def test_delete_note_with_incoming_relations_needs_force() -> None:
    ds = base()
    version = ds.version("p1")
    assert codes(
        fails(ds, {"op": "delete_note", "note": g("p1"), "version": version})
    ) == {(0, "has_incoming_relations")}
    result = ok(
        ds, {"op": "delete_note", "note": g("p1"), "version": version, "force": True}
    )
    assert result.dataset.note("p1") is None
    assert result.dataset.relations == ()


def test_rename_keeps_relations() -> None:
    ds = base()
    result = ok(
        ds,
        {
            "op": "update_note",
            "note": g("p2"),
            "version": ds.version("p2"),
            "fields": {"name": "Renamed"},
        },
    )
    assert set(result.dataset.relations) == set(ds.relations)


def test_final_state_is_validated_for_touched_notes_only() -> None:
    broken = dataset(person("p1", "A", date_start="bad"), person("p2", "B"))
    ds = broken
    errs = fails(
        ds,
        {
            "op": "update_note",
            "note": g("p2"),
            "version": ds.version("p2"),
            "fields": {"date_start": "soon"},
        },
    )
    assert [(e.op, e.code, e.field) for e in errs.errors] == [
        (0, "invalid_date", "date_start")
    ]
    fine = ok(
        ds,
        {
            "op": "update_note",
            "note": g("p2"),
            "version": ds.version("p2"),
            "fields": {"notes": "x"},
        },
    )
    assert fine.dataset.note("p2") is not None


def test_create_with_explicit_guid_must_be_new() -> None:
    errs = fails(base(), {**create_person(), "guid": "p1"})
    assert codes(errs) == {(0, "duplicate_guid")}


def test_pictures_produce_media_actions() -> None:
    ds = base()
    first = ok(
        ds, {"op": "set_picture", "note": g("p1"), "upload_id": "abc.png", "alt": "Alt"}
    )
    note = first.dataset.note("p1")
    assert note is not None
    assert (note.picture, note.picture_alt) == ("uh_test-person-a.png", "Alt")
    assert [(m.kind, m.name, m.upload_id) for m in first.media] == [
        ("write", "uh_test-person-a.png", "abc.png")
    ]
    second = ok(
        first.dataset, {"op": "set_picture", "note": g("p1"), "upload_id": "def.jpg"}
    )
    assert [(m.kind, m.name) for m in second.media] == [
        ("delete", "uh_test-person-a.png"),
        ("write", "uh_test-person-a.jpg"),
    ]
    removed = ok(second.dataset, {"op": "remove_picture", "note": g("p1")})
    assert [(m.kind, m.name) for m in removed.media] == [
        ("delete", "uh_test-person-a.jpg")
    ]
    assert codes(fails(removed.dataset, {"op": "remove_picture", "note": g("p1")})) == {
        (0, "no_picture")
    }
    assert codes(
        fails(ds, {"op": "set_picture", "note": g("p1"), "upload_id": "x.bmp"})
    ) == {(0, "bad_upload")}


def test_renaming_or_deleting_a_person_moves_or_removes_the_picture() -> None:
    ds = ok(
        base(), {"op": "set_picture", "note": g("p1"), "upload_id": "abc.png"}
    ).dataset
    renamed = ok(
        ds,
        {
            "op": "update_note",
            "note": g("p1"),
            "version": ds.version("p1"),
            "fields": {"name": "Other Name"},
        },
    )
    note = renamed.dataset.note("p1")
    assert note is not None
    assert note.picture == "uh_other-name.png"
    assert [(m.kind, m.name, m.new_name) for m in renamed.media] == [
        ("rename", "uh_test-person-a.png", "uh_other-name.png")
    ]
    deleted = ok(
        ds,
        {
            "op": "delete_note",
            "note": g("p1"),
            "version": ds.version("p1"),
            "force": True,
        },
    )
    assert [(m.kind, m.name) for m in deleted.media] == [
        ("delete", "uh_test-person-a.png")
    ]


def inverse_cases() -> dict[str, tuple[Dataset, list[dict[str, Any]]]]:
    ds = base()
    v = ds.version
    with_pic = ok(
        ds, {"op": "set_picture", "note": g("p1"), "upload_id": "o.png", "alt": "old"}
    ).dataset
    return {
        "create_note": (
            ds,
            [
                create_person(),
                {
                    "op": "set_relation",
                    "source": r("new1"),
                    "target": g("e1"),
                    "description": "d",
                    "reverse_description": "b",
                },
            ],
        ),
        "update_note": (
            ds,
            [
                {
                    "op": "update_note",
                    "note": g("p1"),
                    "version": v("p1"),
                    "fields": {"name": "Z", "notes": "n"},
                    "tags": [PERIOD, REGION, "UH::Region::Asia"],
                }
            ],
        ),
        "delete_note": (
            ds,
            [{"op": "delete_note", "note": g("p1"), "version": v("p1"), "force": True}],
        ),
        "set_relation": (
            ds,
            [
                {
                    "op": "set_relation",
                    "source": g("p1"),
                    "target": g("p2"),
                    "description": "changed",
                    "important": False,
                },
                {
                    "op": "set_relation",
                    "source": g("p1"),
                    "target": g("e1"),
                    "description": "new",
                    "reverse_description": "r",
                },
            ],
        ),
        "delete_relation": (
            ds,
            [{"op": "delete_relation", "source": g("p1"), "target": g("p2")}],
        ),
        "set_picture": (
            with_pic,
            [
                {
                    "op": "set_picture",
                    "note": g("p1"),
                    "upload_id": "n.jpg",
                    "alt": "new",
                }
            ],
        ),
        "remove_picture": (with_pic, [{"op": "remove_picture", "note": g("p1")}]),
    }


def test_inverse_restores_the_original_for_every_reversible_op() -> None:
    names = {
        typing.get_args(t.model_fields["op"].annotation)[0]
        for t in typing.get_args(typing.get_args(Op)[0])
    }
    cases = inverse_cases()
    assert set(cases) == names
    for name, (ds, ops) in cases.items():
        result = ok(ds, *ops)
        assert not same(result.dataset, ds), name
        undone = apply(result.dataset, result.inverse, guids())
        assert isinstance(undone, Result), (name, undone)
        assert same(undone.dataset, ds), name


def test_inverse_of_a_full_slot_swap_is_applicable() -> None:
    targets = [person(f"t{i}", f"T{i}") for i in range(6)]
    rels = tuple(Relation("p1", f"t{i}", "", i < 5) for i in range(6))
    ds = dataset(person("p1", "A"), *targets, relations=rels)
    result = ok(
        ds,
        {
            "op": "set_relation",
            "source": g("p1"),
            "target": g("t0"),
            "description": "",
            "important": False,
        },
        {
            "op": "set_relation",
            "source": g("p1"),
            "target": g("t5"),
            "description": "",
            "important": True,
        },
    )
    undone = apply(result.dataset, result.inverse, guids())
    assert isinstance(undone, Result)
    assert same(undone.dataset, ds)


def test_a_ref_deleted_in_the_same_changeset_is_unknown() -> None:
    errs = fails(
        base(),
        create_person("a"),
        {"op": "delete_note", "note": r("a")},
        {"op": "update_note", "note": r("a"), "fields": {"notes": "x"}},
    )
    assert codes(errs) == {(2, "unknown_note")}


def test_old_errors_of_the_relation_target_do_not_block() -> None:
    ds = dataset(person("p1", "A"), person("p2", "B", date_start="bad"))
    result = ok(
        ds,
        {"op": "set_relation", "source": g("p1"), "target": g("p2"), "description": ""},
    )
    assert result.dataset.note("p1") is not None


def test_reverse_relation_errors_name_the_reverse_fields() -> None:
    errs = fails(
        base(),
        {
            "op": "set_relation",
            "source": g("q1"),
            "target": g("p1"),
            "description": "a",
            "reverse_description": "b",
        },
    )
    assert [e.field for e in errs.errors] == ["source"]


def test_replaced_and_removed_pictures_are_kept_for_the_inverse() -> None:
    ds = ok(
        base(), {"op": "set_picture", "note": g("p1"), "upload_id": "o.png"}
    ).dataset
    same_name = ok(ds, {"op": "set_picture", "note": g("p1"), "upload_id": "n.png"})
    (write,) = same_name.media
    assert (write.kind, write.keep_as.endswith(".png")) == ("write", True)
    removed = ok(ds, {"op": "remove_picture", "note": g("p1")})
    (delete,) = removed.media
    assert (delete.kind, delete.keep_as.endswith(".png")) == ("delete", True)
    undone = apply(removed.dataset, removed.inverse, guids())
    assert isinstance(undone, Result)
    assert [(m.kind, m.name, m.upload_id) for m in undone.media] == [
        ("write", "uh_test-person-a.png", delete.keep_as)
    ]


def test_a_picture_description_needs_a_picture() -> None:
    def describe(ds: Dataset) -> dict[str, Any]:
        return {
            "op": "update_note",
            "note": g("p1"),
            "version": ds.version("p1"),
            "fields": {"picture_alt": "A face"},
        }

    assert codes(fails(base(), describe(base()))) == {(0, "unknown_field")}
    ds = ok(
        base(), {"op": "set_picture", "note": g("p1"), "upload_id": "o.png"}
    ).dataset
    result = ok(ds, describe(ds))
    note = result.dataset.note("p1")
    assert note is not None
    assert note.picture_alt == "A face"
    undone = apply(result.dataset, result.inverse, guids())
    assert isinstance(undone, Result)
    assert same(undone.dataset, ds)


def test_deleting_and_renaming_a_person_with_a_picture_are_reversible() -> None:
    ds = ok(
        base(), {"op": "set_picture", "note": g("p1"), "upload_id": "o.png", "alt": "x"}
    ).dataset
    for op in (
        {
            "op": "delete_note",
            "note": g("p1"),
            "version": ds.version("p1"),
            "force": True,
        },
        {
            "op": "update_note",
            "note": g("p1"),
            "version": ds.version("p1"),
            "fields": {"name": "Zed"},
        },
    ):
        result = ok(ds, op)
        undone = apply(result.dataset, result.inverse, guids())
        assert isinstance(undone, Result)
        assert same(undone.dataset, ds)


def test_relation_errors_name_notes_and_keep_the_guid_apart() -> None:
    targets = [person(f"t{i}", f"T{i}") for i in range(6)]
    ds = dataset(person("p1", "Test Person A"), qa("q1", "Who?"), *targets)
    full = ok(
        ds,
        *[
            {
                "op": "set_relation",
                "source": g("p1"),
                "target": g(f"t{i}"),
                "description": "",
                "important": True,
            }
            for i in range(5)
        ],
    ).dataset

    slots = fails(
        full,
        {
            "op": "set_relation",
            "source": g("p1"),
            "target": g("t5"),
            "description": "",
            "important": True,
        },
    ).errors[0]
    assert slots.message == (
        "Test Person A (1800–1850) already has 5 important person relations"
    )
    assert slots.guid == "p1"

    wrong = fails(
        full,
        {"op": "set_relation", "source": g("p1"), "target": g("q1"), "description": ""},
    ).errors[0]
    assert (
        wrong.message == "Who? is a qa, only persons, events and periods can be related"
    )
    assert wrong.guid == "q1"


def test_a_change_that_breaks_a_relation_of_another_note_is_refused() -> None:
    ds = dataset(
        person("p1", "Test Person A"),
        person("p2", "Test Person B"),
        relations=(Relation("p1", "p2", "Test Treaty (1815): signed", True),),
    )
    errors = fails(
        ds,
        {
            "op": "update_note",
            "note": g("p2"),
            "version": ds.version("p2"),
            "fields": {"date_start": "", "date_end": ""},
        },
    )
    assert codes(errors) == {(0, "ambiguous_description")}
