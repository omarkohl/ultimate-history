import json
from collections.abc import Callable
from dataclasses import replace
from pathlib import Path
from typing import Any

import pytest

from tests.factories import period
from uh.codec import LoadErrors, decode, encode, path_of, row_of
from uh.model import Dataset, Note, Relation, Tag, guid_of, note_id

DATA = Path(__file__).resolve().parent.parent / "src" / "data"

TAGS = ("UH::Period::19th_Century", "UH::Region::Europe")


def person(
    guid: str,
    name: str,
    start: str = "1800",
    end: str = "1850",
    picture: str = "",
    picture_alt: str = "",
) -> Note:
    return Note(
        guid=guid,
        type="person",
        name=name,
        known_for=f"known {name}",
        date_start=start,
        date_end=end,
        picture=picture,
        picture_alt=picture_alt,
        tags=TAGS,
    )


def event(guid: str, name: str, start: str = "1810", end: str = "") -> Note:
    return Note(
        guid=guid,
        type="event",
        name=name,
        summary=f"sum {name}",
        date_start=start,
        date_end=end,
        tags=TAGS,
    )


def qa(guid: str, question: str = "Q?") -> Note:
    return Note(guid=guid, type="qa", question=question, answer="A", tags=TAGS)


def cloze(guid: str, text: str = "A {{c1::b}}") -> Note:
    return Note(guid=guid, type="cloze", text=text, tags=TAGS)


def files_of(ds: Dataset) -> dict[str, bytes]:
    return encode(ds)


def decoded(files: dict[str, bytes]) -> Dataset:
    result = decode(files)
    assert isinstance(result, Dataset), result
    return result


def errors_of(files: dict[str, bytes]) -> LoadErrors:
    result = decode(files)
    assert isinstance(result, LoadErrors), result
    return result


def sample() -> Dataset:
    return Dataset(
        notes=(
            person(
                "p1",
                "Test Person B",
                "1801",
                "1851",
                picture="uh_b.png",
                picture_alt='A "quoted" <b> & more',
            ),
            person("p2", "test person a"),
            event("e1", "Test Event A", "c. 1,700,000 BCE"),
            qa("q1"),
            cloze("c1"),
        ),
        relations=(
            Relation("p1", "p2", "friend: of A", True),
            Relation("p1", "e1", "took part", True),
            Relation("q1", "p2", "", False),
            Relation("c1", "e1", "about it", True),
            Relation("e1", "p1", "", False),
        ),
        tags=(Tag("UH::Region::Europe", "Europe"), Tag("UH::Period::19th_Century")),
    )


def changed(ds: Dataset, guid: str, edit: Callable[[Any], None]) -> dict[str, bytes]:
    files = encode(ds)
    value = json.loads(files[path_of(guid)])
    edit(value)
    return {**files, path_of(guid): json.dumps(value).encode()}


def codes(files: dict[str, bytes]) -> set[tuple[str, str]]:
    return {(e.file, e.code) for e in errors_of(files).errors}


def test_real_data_round_trips_byte_identical() -> None:
    files = {
        p.relative_to(DATA).as_posix(): p.read_bytes()
        for p in DATA.rglob("*")
        if p.is_file()
    }
    assert encode(decoded(files)) == files


def test_round_trip_of_constructed_dataset() -> None:
    ds = sample()
    again = decoded(files_of(ds))
    assert {n.guid: n for n in again.notes} == {n.guid: n for n in ds.notes}
    assert set(again.relations) == set(ds.relations)
    assert set(again.tags) == set(ds.tags)


def test_a_note_file_has_only_what_is_filled_in_one_line_per_field() -> None:
    ds = Dataset(
        notes=(person("p1", "Test Person Ä", end=""), event("e1", "Test Event A")),
        relations=(Relation("p1", "e1", 'a "word"', True, one_way=True),),
    )
    assert (
        encode(ds)["notes/cDE.json"].decode()
        == """{
  "type": "person",
  "name": "Test Person Ä",
  "known_for": "known Test Person Ä",
  "date_start": "1800",
  "tags": [
    "UH::Period::19th_Century",
    "UH::Region::Europe"
  ],
  "relations": [
    {
      "target": "ZTE",
      "description": "a \\"word\\"",
      "important": true,
      "one_way": true
    }
  ]
}
"""
    )


def test_the_order_in_memory_does_not_change_the_files() -> None:
    ds = sample()
    turned = Dataset(ds.notes[::-1], ds.relations[::-1], ds.tags[::-1])
    assert encode(turned) == encode(ds)
    assert decoded(encode(turned)) == decoded(encode(ds))


def test_a_rename_changes_only_the_file_of_the_note() -> None:
    ds = sample()
    notes = tuple(replace(n, name="New") if n.guid == "p2" else n for n in ds.notes)
    before, after = encode(ds), encode(replace(ds, notes=notes))
    assert {f for f in after if after[f] != before[f]} == {path_of("p2")}


def test_notes_are_ordered_by_kind_and_title() -> None:
    order = [n.guid for n in decoded(files_of(sample())).notes]
    assert order == ["p2", "p1", "e1", "q1", "c1"]


def test_decode_tolerates_bom_crlf_and_another_layout() -> None:
    files = files_of(sample())
    messy = {
        name: b"\xef\xbb\xbf"
        + json.dumps(json.loads(content), indent=4).replace("\n", "\r\n").encode()
        for name, content in files.items()
    }
    assert decoded(messy) == decoded(files)


def bad_important(value: Any) -> None:
    value["relations"][0]["important"] = "yes"


def twice(value: Any) -> None:
    value["relations"] += value["relations"]


@pytest.mark.parametrize(
    ("edit", "code"),
    [
        (lambda v: v.update(known_four="x"), "unknown_field"),
        (lambda v: v.update(question="x"), "unknown_field"),
        (lambda v: v["relations"][0].update(name="x"), "unknown_field"),
        (lambda v: v.update(type="place"), "bad_type"),
        (lambda v: v.pop("type"), "bad_type"),
        (lambda v: v.update(name=1800), "bad_value"),
        (lambda v: v.update(tags="UH::Region::Europe"), "bad_value"),
        (lambda v: v.update(relations=["ZTE"]), "bad_value"),
        (lambda v: v["relations"][0].pop("target"), "bad_value"),
        (lambda v: v["relations"][0].update(target="!!"), "bad_value"),
        (bad_important, "bad_value"),
        (twice, "duplicate_relation"),
        (lambda v: v["relations"][0].update(target="bm9wZQ"), "unknown_reference"),
        (lambda v: v["relations"][0].update(target="cTE"), "bad_target_type"),
    ],
)
def test_a_wrong_value_is_reported_with_its_file(
    edit: Callable[[Any], None], code: str
) -> None:
    assert codes(changed(sample(), "p1", edit)) == {(path_of("p1"), code)}


@pytest.mark.parametrize(
    ("content", "code"),
    [
        (b"<<<<<<< HEAD", "bad_json"),
        (b"[]", "bad_value"),
        (b"\xff", "bad_encoding"),
        (b'{"type": "qa", "answer": "a", "answer": "b"}', "duplicate_field"),
    ],
)
def test_a_file_that_cannot_be_read_is_reported_once(content: bytes, code: str) -> None:
    files = {**files_of(sample()), path_of("p2"): content}
    assert codes(files) == {(path_of("p2"), code)}


def test_a_json_error_names_the_line() -> None:
    files = {**files_of(sample()), path_of("q1"): b'{\n  "type": "qa",\n  oops\n}'}
    (err,) = errors_of(files).errors
    assert err.message.startswith("line 3: ")


def test_errors_of_all_files_are_collected() -> None:
    files = {**files_of(sample()), path_of("q1"): b"", path_of("c1"): b""}
    assert len(errors_of(files).errors) == 2


@pytest.mark.parametrize("name", ["otto von bismarck", "cDF", ""])
def test_the_file_name_must_be_the_id_of_the_note(name: str) -> None:
    files = files_of(sample())
    file = f"notes/{name}.json"
    files[file] = files[path_of("q1")]
    assert codes(files) == {(file, "bad_file_name")}


def test_missing_tags_are_an_error() -> None:
    files = files_of(sample())
    del files["tags.json"]
    assert codes(files) == {("tags.json", "missing_file")}


def test_two_merged_branches_can_give_too_many_important_relations() -> None:
    others = [person(f"o{i}", f"Test Person {i}") for i in range(6)]
    ds = Dataset(
        (person("p1", "Source"), *others),
        tuple(Relation("p1", n.guid, "", True) for n in others),
    )
    assert codes(encode(ds)) == {(path_of("p1"), "too_many_important")}


def test_one_way_marks_are_dropped_when_there_is_a_reverse_relation() -> None:
    ds = Dataset(
        (person("p1", "Test Person A"), event("e1", "Test Event A")),
        (Relation("p1", "e1", "x", True, one_way=True), Relation("e1", "p1", "back")),
    )
    assert not any(r.one_way for r in decoded(encode(ds)).relations)


def test_note_id_round_trip() -> None:
    guid = "G,Ig;XAg{@/#?|"
    assert "/" not in note_id(guid)
    assert guid_of(note_id(guid)) == guid
    with pytest.raises(ValueError, match="note id"):
        guid_of("!!!")


def test_version_ignores_target_rename_but_not_own_changes() -> None:
    ds = sample()
    base = ds.version("p1")
    renamed = Dataset(
        notes=tuple(
            replace(n, name="Other") if n.guid == "p2" else n for n in ds.notes
        ),
        relations=ds.relations,
        tags=ds.tags,
    )
    assert renamed.version("p1") == base
    changed = Dataset(
        notes=ds.notes,
        relations=tuple(
            Relation(r.source, r.target, "new", r.important)
            if (r.source, r.target) == ("p1", "p2")
            else r
            for r in ds.relations
        ),
        tags=ds.tags,
    )
    assert changed.version("p1") != base


def test_picture_name_with_quote_round_trips() -> None:
    ds = Dataset(notes=(person("p1", "A", picture='a"b.png'),))
    assert decoded(files_of(ds)).notes == ds.notes


def test_references_on_a_card_are_sorted_by_name_and_generated_from_target() -> None:
    ds = Dataset(
        notes=(
            person("p1", "Source"),
            person("p2", "b Target"),
            person("p3", "A Target", "1", ""),
        ),
        relations=(Relation("p1", "p2", "x", True), Relation("p1", "p3", "", True)),
    )
    row = row_of(ds.notes[0], ds)
    assert row["related person 1"] == "A Target (1)"
    assert row["related person 2"] == "b Target (1800–1850): x"
    assert row["personal notes"] == ""


def test_relation_cells_show_only_the_years_of_exact_dates() -> None:
    notes = (
        person("p1", "Test Person A", start="5 May 1800", end="June 1850"),
        event("e1", "Test Event A", start="21 February 1916", end="18 December 1916"),
        event("e2", "Test Event B", start="18 June 1815"),
        period("t1", "Test Era", date_end=""),
    )
    relations = (
        Relation("p1", "e1", "x", True),
        Relation("p1", "e2", "y", True),
        Relation("p1", "t1", "", True),
        Relation("e1", "p1", "z", True),
    )
    ds = Dataset(notes, relations)
    row = row_of(notes[0], ds)
    assert row["related event 1"] == "Test Event A (1916): x"
    assert row["related event 2"] == "Test Event B (1815): y"
    assert row["related period 1"] == "Test Era (1700–today)"
    assert row_of(notes[1], ds)["related person 1"] == "Test Person A (1800–1850): z"
