"""The notes as a reader of one language sees them."""

from dataclasses import replace
from typing import Any

from uh.model import Dataset, Language, Note, Relation


def localize(dataset: Dataset, language: Language | None) -> Dataset:
    """A text without a translation stays English. GUIDs, dates and tags stay too."""
    if language is None:
        return dataset

    def note(n: Note) -> Note:
        found = n.translations.get(language)
        return replace(n, **dict[str, Any](found.texts)) if found else n

    def relation(r: Relation) -> Relation:
        text = r.translations.get(language)
        return replace(r, description=text) if text else r

    return replace(
        dataset,
        notes=tuple(note(n) for n in dataset.notes),
        relations=tuple(relation(r) for r in dataset.relations),
    )
