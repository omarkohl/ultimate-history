import base64
import hashlib
import json
import re
from collections import defaultdict
from collections.abc import Iterable
from dataclasses import dataclass, field, replace
from typing import Any, Literal

NoteType = Literal["person", "event", "qa", "cloze", "period"]
Language = Literal["de", "es", "pt"]
LANGUAGES: tuple[Language, ...] = ("de", "es", "pt")
MAX_IMPORTANT = 5
TARGET_KINDS: tuple[NoteType, ...] = ("person", "event", "period")


@dataclass(frozen=True)
class Translation:
    """`checked` has a hash of each English text that it is still correct for."""

    guid: str = ""
    texts: dict[str, str] = field(default_factory=dict)
    checked: dict[str, str] = field(default_factory=dict)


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
    translations: dict[Language, Translation] = field(default_factory=dict, hash=False)


@dataclass(frozen=True)
class Relation:
    source: str
    target: str
    description: str = ""
    important: bool = False
    one_way: bool = False
    translations: dict[Language, str] = field(default_factory=dict, hash=False)
    checked: dict[Language, str] = field(default_factory=dict, hash=False)


@dataclass(frozen=True)
class Tag:
    name: str
    description: str = ""


@dataclass(frozen=True)
class Dataset:
    notes: tuple[Note, ...] = ()
    relations: tuple[Relation, ...] = ()
    tags: tuple[Tag, ...] = ()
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
        "note": {
            **note.__dict__,
            "tags": sorted(note.tags),
            "translations": {k: t.__dict__ for k, t in note.translations.items()},
        },
        "relations": sorted(
            [r.target, r.description, r.important, r.translations, r.checked]
            for r in outgoing
        ),
    }
    blob = json.dumps(payload, sort_keys=True, ensure_ascii=False)
    return hashlib.sha256(blob.encode()).hexdigest()[:16]


def text_hash(text: str) -> str:
    return hashlib.sha256(text.encode()).hexdigest()[:8]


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


def shown(note: Note, language: Language | None = None) -> Note:
    """The note for a reader: a text in their language, else English, else any."""
    texts: dict[str, str] = {}
    for other in reversed(LANGUAGES):
        if found := note.translations.get(other):
            texts |= {f: t for f, t in found.texts.items() if t}
    texts = {f: t for f, t in texts.items() if not getattr(note, f)}
    if language and (own := note.translations.get(language)):
        texts |= {f: t for f, t in own.texts.items() if t}
    return replace(note, **dict[str, Any](texts)) if texts else note


def shown_description(relation: Relation, language: Language | None = None) -> str:
    texts = relation.translations
    own = texts.get(language, "") if language else ""
    others = (texts.get(k, "") for k in LANGUAGES)
    return own or relation.description or next(filter(None, others), "")


def titled(note: Note) -> Note:
    """Like `shown`, but fast for the many notes that have an English title."""
    return note if note.name or note.question or note.text else shown(note)


def title_of(note: Note) -> str:
    note = titled(note)
    return note.name or note.question or note.text
