import json
from dataclasses import replace

import pytest

from tests.factories import PERIOD, REGION, cloze, dataset, event, period, person, qa
from uh.codec import decode, encode, path_of
from uh.model import LANGUAGES, Dataset, Note, Relation
from uh.validation import (
    Error,
    autofix,
    check_files,
    period_mismatches,
    periods_of,
    validate,
)


def codes(errors: list[Error]) -> set[str]:
    return {e.code for e in errors}


def test_valid_dataset_has_no_errors() -> None:
    ds = dataset(
        person("p1", "A"),
        person("p2", "B"),
        event("e1", "E"),
        qa("q1"),
        cloze("c1"),
        relations=(Relation("p1", "p2", "x", True), Relation("q1", "e1", "", False)),
    )
    assert validate(ds, []) == []


def test_error_names_note_field_and_code() -> None:
    ds = dataset(person("p1", "A", date_start="soon"))
    (err,) = validate(ds, [])
    assert (err.guid, err.field, err.code) == ("p1", "date_start", "invalid_date")


def test_more_than_five_in_anki_relations_per_type() -> None:
    notes = [person(f"t{i}", f"T{i}") for i in range(6)]
    rels = tuple(Relation("p1", f"t{i}", "", True) for i in range(6))
    ds = dataset(person("p1", "A"), *notes, relations=rels)
    assert codes(validate(ds, [])) == {"too_many_important"}
    extra = tuple(replace(r, important=r.target != "t5") for r in rels)
    assert validate(replace(ds, relations=extra), []) == []


def test_self_relation() -> None:
    ds = dataset(person("p1", "A"), relations=(Relation("p1", "p1", "", False),))
    assert codes(validate(ds, [])) == {"self_relation"}


def test_relation_ends_must_exist_and_target_must_be_person_or_event() -> None:
    ds = dataset(
        person("p1", "A"),
        qa("q1"),
        relations=(Relation("p1", "nope", "", False), Relation("p1", "q1", "", False)),
    )
    assert codes(validate(ds, [])) == {"unknown_note", "bad_target_type"}


def test_region_and_period_tags_required_and_in_vocabulary() -> None:
    ds = dataset(
        replace(person("p1", "A"), tags=(REGION,)),
        replace(person("p2", "B"), tags=(PERIOD,)),
        replace(person("p3", "C"), tags=(PERIOD, REGION, "UH::Theme::Nope")),
    )
    found = {(e.guid, e.code) for e in validate(ds, [])}
    assert found == {
        ("p1", "missing_period_tag"),
        ("p2", "missing_region_tag"),
        ("p3", "unknown_tag"),
    }


def test_cloze_syntax() -> None:
    ds = dataset(
        cloze("c1", "no deletion"),
        cloze("c2", "{{c1::open"),
        cloze("c3", "{{c2::a::hint}}"),
        cloze("c4", "{{c1::}} {{c2::b}}"),
        cloze("c5", "{{c1::a}} {{c2:: ::hint}}"),
    )
    assert {(e.guid, e.code) for e in validate(ds, [])} == {
        ("c1", "bad_cloze"),
        ("c2", "bad_cloze"),
        ("c4", "bad_cloze"),
        ("c5", "bad_cloze"),
    }


def test_duplicate_name_known_for_and_summary() -> None:
    ds = dataset(
        person("p1", "A", known_for="same"),
        person("p2", "A", known_for="same"),
        event("e1", "E", summary="s"),
        event("e2", "E2", summary="s"),
        person("p3", "E"),
    )
    found = {(e.guid, e.field) for e in validate(ds, []) if e.code == "duplicate_value"}
    assert found == {
        ("p1", "name"),
        ("p2", "name"),
        ("p1", "known_for"),
        ("p2", "known_for"),
        ("e1", "summary"),
        ("e2", "summary"),
    }


def test_whitespace() -> None:
    ds = dataset(person("p1", "A ", known_for="k", notes=" x"), qa("q1", "Q?\n"))
    found = {(e.guid, e.field) for e in validate(ds, []) if e.code == "whitespace"}
    assert found == {("p1", "name"), ("p1", "notes"), ("q1", "question")}


def test_image_rules() -> None:
    ds = dataset(
        person("p1", "Test Person A", picture="uh_test-person-a.png"),
        person("p2", "Test Person B", picture="wrong.png"),
        person("p3", "Test Person C", picture="uh_test-person-c.png"),
    )
    media = ["uh_test-person-a.png", "wrong.png", "uh_unused.jpg", "font.ttf"]
    found = {(e.guid, e.code) for e in validate(ds, media)}
    assert found == {
        ("p2", "image_name"),
        ("p3", "image_missing"),
        ("", "image_unreferenced"),
    }


def files_of(ds: Dataset) -> dict[str, bytes]:
    return encode(ds)


def test_non_canonical_file_is_reported_per_file() -> None:
    files = files_of(dataset(person("p1", "A"), qa("q1")))
    files[path_of("q1")] = files[path_of("q1")].replace(b"  ", b" ")
    errs = check_files(files, [])
    assert [(e.guid, e.field, e.code) for e in errs] == [
        ("", path_of("q1"), "not_canonical")
    ]


def test_check_files_reports_load_errors() -> None:
    files = files_of(dataset(person("p1", "A")))
    del files["tags.json"]
    assert codes(check_files(files, [])) == {"missing_file"}


def test_autofix_restores_the_canonical_form() -> None:
    files = files_of(dataset(person("p1", "A"), qa("q1")))
    messy = {n: json.dumps(json.loads(c)).encode() for n, c in files.items()}
    fixed = autofix(messy, [], lambda: "new")
    assert not isinstance(fixed, list)
    assert fixed.files == files


def test_autofix_does_not_guess_a_missing_target() -> None:
    ds = dataset(
        person("p1", "Source"),
        person("p2", "Target"),
        relations=(Relation("p1", "p2", "x", True),),
    )
    files = files_of(ds)
    for language in (None, *LANGUAGES):
        del files[path_of("p2", language)]
    fixed = autofix(files, [], lambda: "new")
    assert isinstance(fixed, list)
    assert codes(fixed) == {"unknown_reference"}


def test_autofix_renames_images_and_never_overwrites() -> None:
    ds = dataset(
        person("p1", "Test Person A", picture="old.png"),
        person("p2", "Test Person B", picture="b.png"),
    )
    fixed = autofix(
        files_of(ds), ["old.png", "b.png", "uh_test-person-b.png"], lambda: "new"
    )
    assert not isinstance(fixed, list)
    assert fixed.renames == (("old.png", "uh_test-person-a.png"),)
    names = {n.name: n.picture for n in decode_notes(fixed.files)}
    assert names == {"Test Person A": "uh_test-person-a.png", "Test Person B": "b.png"}


def decode_notes(files: dict[str, bytes]) -> tuple[Note, ...]:
    ds = decode(files)
    assert isinstance(ds, Dataset)
    return ds.notes


def test_autofix_lowercases_the_extension() -> None:
    ds = dataset(person("p1", "Test Person A", picture="uh_test-person-a.PNG"))
    fixed = autofix(files_of(ds), ["uh_test-person-a.PNG"], lambda: "new")
    assert not isinstance(fixed, list)
    assert fixed.renames == (("uh_test-person-a.PNG", "uh_test-person-a.png"),)


def test_autofix_renames_a_shared_picture_only_once() -> None:
    ds = dataset(
        person("p1", "Test Person A", picture="old.png"),
        person("p2", "Test Person B", picture="old.png"),
    )
    fixed = autofix(files_of(ds), ["old.png"], lambda: "new")
    assert not isinstance(fixed, list)
    assert len(fixed.renames) == 1


def test_names_and_questions_are_required() -> None:
    ds = dataset(person("p1", ""), event("e1", ""), qa("q1", ""))
    found = {(e.guid, e.field) for e in validate(ds, []) if e.code == "missing_name"}
    assert found == {("p1", "name"), ("e1", "name"), ("q1", "question")}


def test_end_must_not_be_before_start() -> None:
    ds = dataset(
        person("p1", "A", date_start="1850", date_end="1800"),
        person("p2", "B", date_start="44 BCE", date_end="20"),
        person("p3", "C", date_start="20 BCE", date_end="44 BCE"),
        person("p4", "D", date_start="", date_end="1800"),
        person("p5", "E", date_start="18 June 1815", date_end="1815"),
        person("p6", "F", date_start="18 June 1815", date_end="1 June 1815"),
    )
    assert {(e.guid, e.code) for e in validate(ds, [])} == {
        ("p1", "end_before_start"),
        ("p3", "end_before_start"),
        ("p6", "end_before_start"),
    }


def test_a_tag_is_listed_once() -> None:
    ds = dataset(replace(person("p1", "A"), tags=(REGION, PERIOD, REGION)))
    assert codes(validate(ds, [])) == {"duplicate_tag"}


def test_names_that_a_relation_cell_cannot_hold_are_refused() -> None:
    ds = dataset(
        event("e1", "Test: Event", date_start=""),
        event("e2", "Test (2) Event", date_start=""),
        event("e3", "Test: Dated Event"),
        event("e4", "Test (Plain) Event", date_start=""),
    )
    assert {(e.guid, e.code) for e in validate(ds, [])} == {
        ("e1", "ambiguous_name"),
        ("e2", "ambiguous_name"),
    }


def test_descriptions_that_a_relation_cell_cannot_hold_are_refused() -> None:
    ds = dataset(
        person("p1", "A"),
        person("p2", "B", date_start="", date_end=""),
        person("p3", "C"),
        relations=(
            Relation("p1", "p2", "Test Treaty (1815): signed", True),
            Relation("p3", "p1", "Test Treaty (1815): signed", True),
            Relation("p1", "p3", " padded", True),
        ),
    )
    assert {(e.guid, e.code) for e in validate(ds, [])} == {
        ("p1", "ambiguous_description"),
        ("p1", "whitespace"),
    }


@pytest.mark.parametrize(
    ("start", "end", "periods"),
    [
        ("1571", "1630", "16th_Century 17th_Century"),
        ("1797", "1828", "19th_Century"),
        ("1780", "1901", "18th_Century 19th_Century 20th_Century"),
        ("1895", "1903", "20th_Century"),
        ("63 BCE", "14", "1st_Century_BCE 1st_Century"),
        ("10 BCE", "30", "1st_Century"),
        ("c. 3,200,000 BCE", "", "Prehistory"),
        ("1571", "", None),
        ("", "1630", None),
    ],
)
def test_periods_of_a_person_are_the_centuries_as_an_adult(
    start: str, end: str, periods: str | None
) -> None:
    note = person("p1", "A", date_start=start, date_end=end)
    assert periods_of(note) == tags_of(periods)


@pytest.mark.parametrize(
    ("start", "end", "periods"),
    [
        ("1618", "1648", "17th_Century"),
        ("1900", "", "19th_Century"),
        ("1798", "August 1801", "18th_Century 19th_Century"),
        ("27 BCE", "180", "1st_Century_BCE 1st_Century 2nd_Century"),
        ("3200 BCE", "", "4th_Millennium_BCE"),
        ("3200 BCE", "2950 BCE", "4th_Millennium_BCE 30th_Century_BCE"),
        ("", "", None),
        ("soon", "", None),
    ],
)
def test_periods_of_an_event_are_all_its_centuries(
    start: str, end: str, periods: str | None
) -> None:
    note = event("e1", "A", date_start=start, date_end=end)
    assert periods_of(note) == tags_of(periods)


def tags_of(periods: str | None) -> set[str] | None:
    return None if periods is None else {f"UH::Period::{p}" for p in periods.split()}


@pytest.mark.parametrize(
    ("change", "code"),
    [
        ({}, None),
        ({"date_end": ""}, None),
        ({"name": "", "summary": "x"}, "missing_name"),
        ({"date_start": ""}, "missing_date"),
        ({"date_end": "soon"}, "invalid_date"),
        ({"date_end": "1600"}, "end_before_start"),
        ({"source_license": ""}, "missing_source"),
    ],
)
def test_rules_of_periods(change: dict[str, str], code: str | None) -> None:
    ds = dataset(period("t1", **{"name": "Test Era", **change}))
    assert codes(validate(ds, [])) == ({code} if code else set())


def test_a_period_needs_a_region_and_no_period_tag() -> None:
    ds = dataset(replace(period("t1", "Test Era"), tags=()))
    assert codes(validate(ds, [])) == {"missing_region_tag"}
    assert period_mismatches(dataset(period("t1", "Test Era"))) == []


def test_a_period_is_listed_once() -> None:
    ds = dataset(period("t1", "Test Era"), period("t2", "Test Era", summary="other"))
    assert codes(validate(ds, [])) == {"duplicate_value"}


def test_a_period_is_a_relation_target_with_its_own_places() -> None:
    eras = [
        period(f"t{i}", f"Test Era {i}", date_start=str(1700 + i)) for i in range(6)
    ]
    ds = dataset(
        event("e1", "Test Event A"),
        *eras,
        relations=tuple(Relation("e1", f"t{i}", "x", i < 5) for i in range(6)),
    )
    assert codes(validate(ds, [])) == set()
    full = replace(
        ds, relations=tuple(replace(r, important=True) for r in ds.relations)
    )
    assert codes(validate(full, [])) == {"too_many_important"}


@pytest.mark.parametrize(
    "text",
    [
        "a<br>b",
        "<b>a</b> <strong>b</strong> <i>c</i> <em>d</em>",
        "H<sub>2</sub>O, 2<sup>nd</sup>",
        "<ul><li>a</li></ul><ol><li>b</li></ol>",
        '<a href="https://example.org/a_(b)?c=1&d=2">x</a>',
        '<a href="http://example.org">x</a>',
        "1 < 2 and 3 <4 and <= 5 and a > b &lt;script&gt;",
    ],
)
def test_html_that_is_allowed(text: str) -> None:
    assert validate(dataset(person("p1", "A", notes=text)), []) == []


@pytest.mark.parametrize(
    "text",
    [
        "<script>alert(1)</script>",
        "<script src=x",
        '<img src="x" onerror="alert(1)">',
        '<b onclick="alert(1)">x</b>',
        '<a href="javascript:alert(1)">x</a>',
        '<a href="https://example.org" onclick="alert(1)">x</a>',
        "<a href='https://example.org'>x</a>",
        "<a>x</a>",
        "<div>x</div>",
        "<BR>",
        "<!-- x -->",
        "<svg/onload=alert(1)>",
        "<{{c1::script}}>",
    ],
)
def test_other_html_is_refused_in_every_text(text: str) -> None:
    ds = dataset(
        person("p1", "A", notes=text),
        event("e1", "B", summary=text),
        relations=(Relation("p1", "e1", text),),
    )
    found = {(e.guid, e.field) for e in validate(ds, []) if e.code == "bad_html"}
    assert found == {("p1", "notes"), ("e1", "summary"), ("p1", "relations")}


def test_a_picture_description_is_plain_text() -> None:
    ds = dataset(person("p1", "A", picture="uh_a.png", picture_alt="A <face>"))
    assert validate(ds, ["uh_a.png"]) == []
