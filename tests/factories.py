from pathlib import Path

from uh.codec import encode, path_of
from uh.model import Dataset, Note, Relation, Tag

REGION = "UH::Region::Europe"
PERIOD = "UH::Period::19th_Century"
VOCABULARY = (Tag(REGION), Tag(PERIOD), Tag("UH::Region::Asia"))


def person(guid: str, name: str, **kw: str) -> Note:
    fields = {"known_for": f"known {name}", "date_start": "1800", "date_end": "1850"}
    return Note(
        guid=guid, type="person", name=name, tags=(PERIOD, REGION), **{**fields, **kw}
    )


def event(guid: str, name: str, **kw: str) -> Note:
    fields = {"summary": f"sum {name}", "date_start": "1810"}
    return Note(
        guid=guid, type="event", name=name, tags=(PERIOD, REGION), **{**fields, **kw}
    )


def qa(guid: str, question: str = "Q?") -> Note:
    return Note(
        guid=guid, type="qa", question=question, answer="A", tags=(PERIOD, REGION)
    )


def cloze(guid: str, text: str = "A {{c1::b}}") -> Note:
    return Note(guid=guid, type="cloze", text=text, tags=(PERIOD, REGION))


def period(guid: str, name: str, **kw: str) -> Note:
    fields = {
        "summary": f"sum {name}",
        "date_start": "1700",
        "date_end": "1900",
        "source_license": "https://example.org",
    }
    return Note(guid=guid, type="period", name=name, tags=(REGION,), **{**fields, **kw})


def dataset(*notes: Note, relations: tuple[Relation, ...] = ()) -> Dataset:
    return Dataset(notes, relations, VOCABULARY)


def make_repo(tmp_path: Path, ds: Dataset | None = None) -> Path:
    ds = ds or dataset(
        person("p1", "Test Person A"),
        person("p2", "Test Person B"),
        event("e1", "Test Event A"),
        qa("q1"),
        relations=(Relation("p1", "p2", "x", True),),
    )
    data = tmp_path / "src" / "data"
    (data / "notes").mkdir(parents=True)
    (tmp_path / "src" / "media").mkdir()
    for name, content in encode(ds).items():
        (data / name).write_bytes(content)
    return tmp_path


def note_file(repo: Path, guid: str) -> Path:
    return repo / "src" / "data" / path_of(guid)
