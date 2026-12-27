"""Finds the texts whose translation is missing or old."""

from collections.abc import Iterator, Mapping
from dataclasses import dataclass, field
from typing import NamedTuple

from uh.codec import translatable
from uh.model import LANGUAGES, Dataset, Language, Translation, text_hash


class Place(NamedTuple):
    """A field of a note, or the description of its relation to `target`."""

    guid: str
    field: str
    target: str = ""


class Text(NamedTuple):
    english: str
    translated: str
    checked: str


type Texts = dict[Place, Text]


@dataclass
class Report:
    total: int = 0
    missing: list[Place] = field(default_factory=list)
    old: list[Place] = field(default_factory=list)


def texts_of(dataset: Dataset, language: Language) -> Iterator[tuple[Place, Text]]:
    for note in dataset.notes:
        t = note.translations.get(language, Translation())
        for name in translatable(note.type):
            english = getattr(note, name)
            if english or any(o.texts.get(name) for o in note.translations.values()):
                text = Text(english, t.texts.get(name, ""), t.checked.get(name, ""))
                yield Place(note.guid, name), text
        for r in dataset.outgoing(note.guid):
            if r.description or any(r.translations.values()):
                there = r.translations.get(language, ""), r.checked.get(language, "")
                place = Place(note.guid, "relation", r.target)
                yield place, Text(r.description, *there)


def without_english(dataset: Dataset) -> list[Place]:
    places = (p for k in LANGUAGES for p, t in texts_of(dataset, k) if not t.english)
    return list(dict.fromkeys(places))


def report(
    dataset: Dataset, language: Language, committed: Mapping[Place, Text]
) -> Report:
    """`committed` has each translation with the English text it was made for."""
    out = Report()
    for place, now in texts_of(dataset, language):
        out.total += 1
        if not now.translated:
            out.missing.append(place)
            continue
        then = committed.get(place)
        if (
            then is not None
            and then.english
            and then.translated == now.translated
            and then.english != now.english
            and now.checked != text_hash(now.english)
        ):
            out.old.append(place)
    return out
