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


def dataset(*notes: Note, relations: tuple[Relation, ...] = ()) -> Dataset:
    return Dataset(notes, relations, VOCABULARY)
