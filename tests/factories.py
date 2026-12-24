from pathlib import Path

from uh.codec import encode
from uh.model import Dataset, Note, Period, Relation, Tag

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


def dataset(*notes: Note, relations: tuple[Relation, ...] = ()) -> Dataset:
    return Dataset(notes, relations, VOCABULARY)


ERA = Period("Test Era", "1700", "1900", REGION, "a test", "https://example.org")


def make_repo(tmp_path: Path, ds: Dataset | None = None) -> Path:
    ds = ds or dataset(
        person("p1", "Test Person A"),
        person("p2", "Test Person B"),
        event("e1", "Test Event A"),
        qa("q1"),
        relations=(Relation("p1", "p2", "x", True),),
    )
    data = tmp_path / "src" / "data"
    data.mkdir(parents=True)
    (tmp_path / "src" / "media").mkdir()
    for name, content in encode(ds).items():
        (data / name).write_bytes(content)
    return tmp_path
