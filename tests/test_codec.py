from dataclasses import replace
from pathlib import Path

import pytest

from tests.factories import period
from uh.codec import LoadErrors, decode, encode
from uh.model import Dataset, Note, Relation, Tag, guid_of, note_id

DATA = Path(__file__).resolve().parent.parent / "src" / "data"
FILES = (
    "person.csv",
    "event.csv",
    "qa.csv",
    "cloze.csv",
    "relation_extra.csv",
    "relation_one_way.csv",
    "tags.csv",
    "period.csv",
)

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


def test_real_data_round_trips_byte_identical() -> None:
    files = {name: (DATA / name).read_bytes() for name in FILES}
    assert encode(decoded(files)) == files


def test_round_trip_of_constructed_dataset() -> None:
    ds = sample()
    again = decoded(files_of(ds))
    assert {n.guid: n for n in again.notes} == {n.guid: n for n in ds.notes}
    assert set(again.relations) == set(ds.relations)
    assert set(again.tags) == set(ds.tags)


def test_encode_is_canonical() -> None:
    files = files_of(sample())
    lines = files["person.csv"].decode().splitlines()
    assert lines[1].startswith('"p2","test person a"')
    assert lines[2].startswith('"p1","Test Person B"')
    assert files["person.csv"].endswith(b'"\n')
    assert b"\r" not in files["person.csv"]
    extra = files["relation_extra.csv"].decode().splitlines()
    assert extra[0] == '"source guid","source","target","description"'
    assert len(extra) == 3


def test_references_are_sorted_by_name_and_generated_from_target() -> None:
    ds = Dataset(
        notes=(
            person("p1", "Source"),
            person("p2", "b Target"),
            person("p3", "A Target", "1", ""),
        ),
        relations=(Relation("p1", "p2", "x", True), Relation("p1", "p3", "", True)),
        tags=(),
    )
    row = next(
        r for r in files_of(ds)["person.csv"].decode().splitlines() if "Source" in r
    )
    assert row.index("A Target (1)") < row.index("b Target (1800–1850): x")


def test_tags_are_sorted_with_comma_space() -> None:
    row = files_of(sample())["qa.csv"].decode().splitlines()[1]
    assert row.endswith('"UH::Period::19th_Century, UH::Region::Europe"')


def test_decode_tolerates_bom_crlf_and_minimal_quoting() -> None:
    files = files_of(sample())
    messy = {
        name: b"\xef\xbb\xbf" + content.replace(b'"', b"").replace(b"\n", b"\r\n")
        for name, content in files.items()
        if name == "tags.csv"
    }
    out = {**files, **messy}
    assert decoded(out).tags == decoded(files).tags


def test_unknown_and_missing_columns_are_errors() -> None:
    files = files_of(sample())
    files["qa.csv"] = files["qa.csv"].replace(b'"answer"', b'"answr"')
    codes = {e.code for e in errors_of(files).errors}
    assert {"unknown_column", "missing_column"} <= codes


def test_unknown_reference_gets_suggestion_and_all_errors_are_collected() -> None:
    files = files_of(sample())
    files["person.csv"] = (
        files["person.csv"]
        .replace(b"test person a (1800", b"test persn a (1800")
        .replace(b"Test Event A (c. 1,700,000 BCE", b"Test Event A (1900")
    )
    errs = errors_of(files).errors
    assert {e.code for e in errs} == {"unknown_reference", "date_mismatch"}


def test_did_you_mean() -> None:
    ds = Dataset(
        notes=(person("p1", "Source"), person("p2", "Napoleon Bonaparte")),
        relations=(Relation("p1", "p2", "x", True),),
    )
    files = files_of(ds)
    files["person.csv"] = files["person.csv"].replace(
        b"Napoleon Bonaparte (", b"Napoleon Bonapart ("
    )
    (err,) = errors_of(files).errors
    assert "did you mean 'Napoleon Bonaparte (1800–1850)'" in err.message


def test_extra_source_resolved_by_label_when_guid_empty() -> None:
    files = files_of(sample())
    files["relation_extra.csv"] = (
        b'"source guid","source","target","description"\n'
        b'"","Test Event A (c. 1,700,000 BCE)",'
        b'"Test Person B (1801\xe2\x80\x931851)","d"\n'
    )
    rel = [r for r in decoded(files).relations if r.source == "e1" and not r.important]
    assert rel == [Relation("e1", "p1", "d", False)]


def test_extra_dangling_source_and_duplicates_are_errors() -> None:
    files = files_of(sample())
    row = b'"nope","x","Test Person B (1801\xe2\x80\x931851)",""\n'
    dup = b'"q1","Q?","test person a (1800\xe2\x80\x931850)",""\n'
    files["relation_extra.csv"] += row + dup
    codes = {e.code for e in errors_of(files).errors}
    assert codes == {"unknown_source", "duplicate_relation"}


def test_relation_in_column_and_extra_is_error() -> None:
    files = files_of(sample())
    files["relation_extra.csv"] += (
        b'"p1","Test Person B (1801\xe2\x80\x931851)",'
        b'"test person a (1800\xe2\x80\x931850)","dup"\n'
    )
    assert {e.code for e in errors_of(files).errors} == {"duplicate_relation"}


def test_bad_picture_cell_is_error() -> None:
    files = files_of(sample())
    files["person.csv"] = files["person.csv"].replace(b'"uh_b.png"', b'"just text"')
    files["person.csv"] = files["person.csv"].replace(b"<img", b"<IMG")
    assert "bad_picture" in {e.code for e in errors_of(files).errors}


def test_missing_file_is_error() -> None:
    files = files_of(sample())
    del files["qa.csv"]
    assert {e.code for e in errors_of(files).errors} == {"missing_file"}


def test_duplicate_guid_is_error() -> None:
    files = files_of(sample())
    files["cloze.csv"] = files["cloze.csv"].replace(b'"c1"', b'"p1"')
    assert "duplicate_guid" in {e.code for e in errors_of(files).errors}


def test_personal_fields_are_written_empty() -> None:
    files = files_of(sample())
    files["qa.csv"] = files["qa.csv"].replace(b'"personal notes"', b'"personal notes"')
    header, row = files["qa.csv"].decode().splitlines()[:2]
    cols = header.split('","')
    cells = row.split('","')
    assert cells[cols.index("personal notes")] == ""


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


def test_duplicate_column_is_error() -> None:
    files = files_of(sample())
    files["qa.csv"] = files["qa.csv"].replace(b'"answer"', b'"question"', 1)
    assert "duplicate_column" in {e.code for e in errors_of(files).errors}


def test_error_row_is_physical_line_number() -> None:
    files = files_of(sample())
    files["qa.csv"] = (
        files["qa.csv"].replace(b'"Q?"', b'"multi\nline"') + b'"only one cell"\n'
    )
    (err,) = errors_of(files).errors
    assert (err.code, err.row) == ("bad_row", 4)


def test_picture_name_with_quote_round_trips() -> None:
    ds = Dataset(notes=(person("p1", "A", picture='a"b.png'),))
    assert decoded(files_of(ds)).notes == ds.notes


def test_rows_with_equal_names_are_ordered_by_guid() -> None:
    ds = Dataset(notes=(qa("z", "Same?"), qa("a", "same?")))
    lines = files_of(ds)["qa.csv"].decode().splitlines()
    assert lines[1].startswith('"a"')


def test_relation_to_a_note_with_only_an_end_date_round_trips() -> None:
    notes = (person("p1", "Test Person A"), person("p2", "Test Person B", start=""))
    relations = (Relation("p1", "p2", "x", True), Relation("p2", "p1", "y", False))
    ds = Dataset(notes, relations)
    loaded = decode(encode(ds))
    assert isinstance(loaded, Dataset), loaded
    assert set(loaded.relations) == set(ds.relations)


def test_relation_cells_show_only_the_years_of_exact_dates() -> None:
    notes = (
        person("p1", "Test Person A", start="5 May 1800", end="June 1850"),
        event("e1", "Test Event A", start="21 February 1916", end="18 December 1916"),
        event("e2", "Test Event B", start="18 June 1815"),
    )
    relations = (
        Relation("p1", "e1", "x", True),
        Relation("p1", "e2", "y", True),
        Relation("e1", "p1", "z", False),
    )
    ds = Dataset(notes, relations)
    files = encode(ds)
    assert b'"Test Event A (1916): x"' in files["event.csv"] + files["person.csv"]
    assert b'"Test Event B (1815): y"' in files["person.csv"]
    assert "Test Person A (1800–1850)".encode() in files["relation_extra.csv"]
    assert b'"21 February 1916","18 December 1916"' in files["event.csv"]
    loaded = decode(files)
    assert isinstance(loaded, Dataset), loaded
    assert set(loaded.relations) == set(ds.relations)


def one_way_sample() -> Dataset:
    return Dataset(
        notes=(person("p1", "Test Person A"), event("e1", "Test Event A")),
        relations=(Relation("p1", "e1", "x", True, one_way=True),),
    )


def test_one_way_marks_have_their_own_file() -> None:
    files = encode(one_way_sample())
    assert files["relation_one_way.csv"].decode().splitlines() == [
        '"source guid","source","target guid","target"',
        '"p1","Test Person A (1800–1850)","e1","Test Event A (1810)"',
    ]
    assert decoded(files).relations == one_way_sample().relations


def test_outdated_one_way_marks_are_dropped() -> None:
    files = encode(one_way_sample())
    ds = one_way_sample()
    without = encode(Dataset(ds.notes, ()))
    without["relation_one_way.csv"] = files["relation_one_way.csv"]
    assert decoded(without).relations == ()
    both = (*ds.relations, Relation("e1", "p1", "back", False))
    answered = encode(Dataset(ds.notes, both))
    answered["relation_one_way.csv"] = files["relation_one_way.csv"]
    assert not any(r.one_way for r in decoded(answered).relations)


def test_a_period_is_a_note_with_relations() -> None:
    ds = Dataset(
        notes=(period("t1", "Test Era", date_end=""), event("e1", "Test Event A")),
        relations=(Relation("t1", "e1", "x", True), Relation("e1", "t1", "y", True)),
    )
    files = encode(ds)
    header, row = files["period.csv"].decode().splitlines()
    assert header.startswith('"guid","name","summary","start date","end date",')
    event_header = files["event.csv"].decode().splitlines()[0]
    assert sorted(header.split(",")) == sorted(event_header.split(","))
    assert row.startswith('"t1","Test Era","sum Test Era","1700","",')
    assert "Test Event A (1810): x" in row
    assert b'"Test Era (1700\xe2\x80\x93today): y"' in files["event.csv"]
    assert set(decoded(files).notes) == set(ds.notes)
    assert set(decoded(files).relations) == set(ds.relations)
