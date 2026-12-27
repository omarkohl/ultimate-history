"""The notes as a reader of one language sees them."""

from dataclasses import replace

from uh.model import Dataset, Language, Relation, shown, shown_description


def localize(dataset: Dataset, language: Language | None) -> Dataset:
    """GUIDs, dates and tags stay as they are."""

    def relation(r: Relation) -> Relation:
        text = shown_description(r, language)
        return r if text == r.description else replace(r, description=text)

    notes = tuple(shown(n, language) for n in dataset.notes)
    relations = tuple(relation(r) for r in dataset.relations)
    if all(a is b for a, b in zip(notes, dataset.notes, strict=True)) and all(
        a is b for a, b in zip(relations, dataset.relations, strict=True)
    ):
        return dataset
    return replace(dataset, notes=notes, relations=relations)
