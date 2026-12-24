import base64
import hashlib
import json
import re
from collections import defaultdict
from collections.abc import Iterable
from dataclasses import dataclass, field
from typing import Literal

NoteType = Literal["person", "event", "qa", "cloze"]
MAX_IMPORTANT = 5


@dataclass(frozen=True)
class Note:
    guid: str
    type: NoteType
    name: str = ""
    known_for: str = ""
    summary: str = ""
    date_start: str = ""
    date_end: str = ""
    picture: str = ""
    picture_alt: str = ""
    question: str = ""
    answer: str = ""
    text: str = ""
    notes: str = ""
    source_license: str = ""
    tags: tuple[str, ...] = ()


@dataclass(frozen=True)
class Relation:
    source: str
    target: str
    description: str = ""
    important: bool = False
    one_way: bool = False


@dataclass(frozen=True)
class Tag:
    name: str
    description: str = ""


@dataclass(frozen=True)
class Period:
    """A named part of history; not a note, so not on an Anki card."""

    name: str
    start: str
    end: str
    region: str
    description: str
    source: str


@dataclass(frozen=True)
class Dataset:
    notes: tuple[Note, ...] = ()
    relations: tuple[Relation, ...] = ()
    tags: tuple[Tag, ...] = ()
    periods: tuple[Period, ...] = ()
    _by_guid: dict[str, Note] = field(init=False, repr=False, compare=False, hash=False)
    _outgoing: dict[str, list[Relation]] = field(
        init=False, repr=False, compare=False, hash=False
    )

    def __post_init__(self) -> None:
        outgoing: dict[str, list[Relation]] = defaultdict(list)
        for r in self.relations:
            outgoing[r.source].append(r)
        object.__setattr__(self, "_by_guid", {n.guid: n for n in self.notes})
        object.__setattr__(self, "_outgoing", dict(outgoing))

    def note(self, guid: str) -> Note | None:
        return self._by_guid.get(guid)

    def outgoing(self, guid: str) -> tuple[Relation, ...]:
        return tuple(self._outgoing.get(guid, ()))

    def version(self, guid: str) -> str:
        return note_version(self._by_guid[guid], self.outgoing(guid))


def note_version(note: Note, outgoing: Iterable[Relation]) -> str:
    """Hash of the note's content; targets are GUIDs, so target renames do not count."""
    payload = {
        "note": {**note.__dict__, "tags": sorted(note.tags)},
        "relations": sorted([r.target, r.description, r.important] for r in outgoing),
    }
    blob = json.dumps(payload, sort_keys=True, ensure_ascii=False)
    return hashlib.sha256(blob.encode()).hexdigest()[:16]


def note_id(guid: str) -> str:
    return base64.urlsafe_b64encode(guid.encode()).decode().rstrip("=")


def guid_of(note_id_: str) -> str:
    if not re.fullmatch(r"[A-Za-z0-9_-]*", note_id_):
        raise ValueError(f"invalid note id: {note_id_!r}")
    padded = note_id_ + "=" * (-len(note_id_) % 4)
    try:
        return base64.urlsafe_b64decode(padded).decode()
    except ValueError as e:
        raise ValueError(f"invalid note id: {note_id_!r}") from e
