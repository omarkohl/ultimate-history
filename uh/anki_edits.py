"""Finds the edits that a person made in Anki, in a CrowdAnki export of the deck."""

import hashlib
from collections.abc import Iterator, Mapping
from dataclasses import dataclass, field, replace
from typing import Any

from uh.changeset import CreateNote, NoteRef, Op, SetRelation, UpdateNote
from uh.codec import DATES, KINDS, OWN_COLUMNS, translatable
from uh.dates import parse_date
from uh.localize import localize
from uh.model import TARGET_KINDS, Dataset, Language, NoteType, Relation
from uh.references import parse_reference

# Anki sets these itself, or the person for the own reviews.
ANKI_TAGS = {"leech", "marked"}
_COMMON = {"notes": "notes", "source & license": "source_license"}


@dataclass(frozen=True)
class DeckNote:
    guid: str
    kind: NoteType
    fields: dict[str, str]
    tags: frozenset[str]
    own_guid: str = ""

    @property
    def title(self) -> str:
        return next(iter(self.fields.values()))


@dataclass(frozen=True)
class Edit:
    title: str
    field: str
    old: str
    new: str
    op: Op


@dataclass(frozen=True)
class Question:
    """A difference that a program must not decide."""

    title: str
    field: str
    old: str
    new: str
    why: str


@dataclass
class Found:
    edits: list[Edit] = field(default_factory=list)
    questions: list[Question] = field(default_factory=list)


@dataclass(frozen=True)
class Names:
    """What a deck in another language calls the things of the English deck."""

    language: Language
    note_types: Mapping[str, NoteType]
    fields: Mapping[str, str]
    tags: Mapping[str, str]


def read_deck(
    deck: Mapping[str, Any], names: Names | None = None
) -> dict[str, DeckNote]:
    """The notes with English field names, tags and dates, but their own GUIDs."""
    kinds = {f"ultimate history | {k}": k for k in KINDS}
    if names:
        kinds = {name.lower(): kind for name, kind in names.note_types.items()}
    models: dict[str, tuple[NoteType, list[str]]] = {}
    for model in deck["note_models"]:
        if kind := kinds.get(model["name"].lower()):
            fields = [f["name"] for f in model["flds"]]
            if names:
                fields = [names.fields.get(f, f) for f in fields]
            models[model["crowdanki_uuid"]] = (kind, [f.lower() for f in fields])
    notes: dict[str, DeckNote] = {}
    for note in deck["notes"]:
        if note["note_model_uuid"] in models:
            kind, columns = models[note["note_model_uuid"]]
            values = [v.replace("&nbsp;", " ").strip() for v in note["fields"]]
            cells = dict(zip(columns, values, strict=True))
            tags = frozenset(note["tags"]) - ANKI_TAGS
            if names:
                tags = frozenset(names.tags.get(t, t) for t in tags)
                for column, attr in OWN_COLUMNS[kind].items():
                    if attr in DATES and column in cells:
                        cells[column] = parse_date(cells[column], names.language)
            notes[note["guid"]] = DeckNote(note["guid"], kind, cells, tags)
    return notes


def find_edits(
    release: Mapping[str, DeckNote],
    export: Mapping[str, DeckNote],
    dataset: Dataset,
    language: Language | None = None,
) -> Found:
    if language:
        found = ((n, n.translations.get(language)) for n in dataset.notes)
        guids = {t.guid: n.guid for n, t in found if t}
        release, export = (_with_guids(d, guids) for d in (release, export))
    return _Search(release, export, dataset, language).run()


def _with_guids(
    deck: Mapping[str, DeckNote], guids: Mapping[str, str]
) -> dict[str, DeckNote]:
    """A note that the person added gets another GUID as its English one."""

    def english(guid: str) -> str:
        return guids.get(guid) or hashlib.sha256(guid.encode()).hexdigest()[:10]

    notes = [replace(n, guid=english(n.guid), own_guid=n.guid) for n in deck.values()]
    return {n.guid: n for n in notes}


class _Search:
    def __init__(
        self,
        release: Mapping[str, DeckNote],
        export: Mapping[str, DeckNote],
        dataset: Dataset,
        language: Language | None,
    ) -> None:
        self.release = release
        self.export = export
        self.dataset = dataset
        self.language = language
        self.shown = localize(dataset, language)
        self.found = Found()
        self.names: dict[tuple[str, str], str] = {}
        for guid, note in [*export.items(), *release.items()]:
            self.names[(note.kind, note.title)] = guid
        for known in self.shown.notes:
            self.names.setdefault((known.type, known.name), known.guid)

    def run(self) -> Found:
        for guid, note in self.export.items():
            new = guid not in self.release and self.dataset.note(guid) is None
            if new:
                self.create(note)
        for guid, note in self.export.items():
            old = self.release.get(guid)
            if self.dataset.note(guid) is None:
                if old is None:
                    self.relations(note, {})
                elif old != note:
                    self.ask(note.title, "note", "", "", "the app deleted this note")
            elif old is None:
                self.ask(note.title, "note", "", "", "not in the release")
            elif old.kind != note.kind:
                self.ask(note.title, "type", old.kind, note.kind, "change it by hand")
            else:
                self.compare(old, note)
        for guid, old in self.release.items():
            if guid not in self.export and self.dataset.note(guid) is not None:
                self.ask(old.title, "deleted", "", "", "delete it in the app, or not")
        return self.found

    def ask(self, title: str, name: str, old: str, new: str, why: str) -> None:
        self.found.questions.append(Question(title, name, old, new, why))

    def create(self, note: DeckNote) -> None:
        fields = {attr: note.fields.get(c, "") for c, attr in _texts(note.kind)}
        op = CreateNote(
            op="create_note",
            guid=note.guid,
            type=note.kind,
            fields=fields,
            tags=sorted(note.tags),
        )
        if self.language:
            own = translatable(note.kind)
            op.fields = {f: v for f, v in fields.items() if f not in own}
            op.translations = {
                self.language: {f: v for f, v in fields.items() if f in own}
            }
            op.guids = {self.language: note.own_guid}
        text = "\n".join(v for v in fields.values() if v)
        self.found.edits.append(Edit(note.title, "new note", "", text, op))
        if note.fields.get("picture"):
            why = "add the picture in the app"
            self.ask(note.title, "picture", "", note.fields["picture"], why)

    def compare(self, old: DeckNote, new: DeckNote) -> None:
        current = self.shown.note(new.guid)
        assert current is not None
        ref, version = NoteRef(guid=new.guid), self.dataset.version(new.guid)
        for column, attr in _texts(new.kind):
            before, after = old.fields.get(column, ""), new.fields.get(column, "")
            now = getattr(current, attr)
            if after in (before, now):
                continue
            if now != before:
                why = f"the app has now: {now or '(empty)'}"
                self.ask(new.title, attr, before, after, why)
                continue
            op = UpdateNote(op="update_note", note=ref, version=version)
            if self.language and attr in translatable(new.kind):
                op.translations = {self.language: {attr: after}}
            else:
                op.fields = {attr: after}
            self.found.edits.append(Edit(new.title, attr, before, after, op))
        pictures = [n.fields.get("picture", "") for n in (old, new)]
        if pictures[0] != pictures[1]:
            why = "change the picture in the app"
            self.ask(new.title, "picture", pictures[0], pictures[1], why)
        tags = (set(current.tags) | (new.tags - old.tags)) - (old.tags - new.tags)
        if tags != set(current.tags):
            op = UpdateNote(
                op="update_note", note=ref, version=version, tags=sorted(tags)
            )
            gone = " ".join(sorted(set(current.tags) - tags))
            added = " ".join(sorted(tags - set(current.tags)))
            self.found.edits.append(Edit(new.title, "tags", gone, added, op))
        self.relations(new, old.fields)

    def relations(self, note: DeckNote, before: Mapping[str, str]) -> None:
        stored = {r.target: r for r in self.shown.outgoing(note.guid)}
        for kind in TARGET_KINDS:
            old = dict(self.cells(kind, before, note.title, ask=False))
            new = dict(self.cells(kind, note.fields, note.title, ask=True))
            # First what frees a place on the card.
            for target in old.keys() - new.keys():
                rel = stored.get(target)
                if rel is not None and rel.important:
                    self.relate(note, kind, rel, old[target][0], "", rel.description)
            for target in new:
                rel = stored.get(target)
                if new[target] == old.get(target):
                    continue
                if rel and rel.important and rel.description == new[target][1]:
                    continue
                if rel and target in old and rel.description != old[target][1]:
                    why = f"the app has now: {rel.description or '(empty)'}"
                    texts = old[target][0], new[target][0]
                    self.ask(note.title, f"related {kind}", *texts, why)
                    continue
                stored_text = rel.description if rel else ""
                shown = old[target][0] if target in old else stored_text
                rel = Relation(note.guid, target)
                self.relate(note, kind, rel, shown, *new[target])

    def relate(
        self,
        note: DeckNote,
        kind: str,
        rel: Relation,
        old: str,
        new: str,
        description: str,
    ) -> None:
        op = SetRelation(
            op="set_relation",
            source=NoteRef(guid=rel.source),
            target=NoteRef(guid=rel.target),
            description=description,
            important=new != "",
        )
        if self.language or description == rel.description:
            op.description = self.english(rel)
        if self.language and description != rel.description:
            op.translations = {self.language: description}
        field_name = f"related {kind}" + ("" if new else ", not on the card now")
        self.found.edits.append(Edit(note.title, field_name, old, new, op))

    def english(self, rel: Relation) -> str:
        found = self.dataset.outgoing(rel.source)
        return next((r.description for r in found if r.target == rel.target), "")

    def cells(
        self, kind: str, fields: Mapping[str, str], title: str, *, ask: bool
    ) -> Iterator[tuple[str, tuple[str, str]]]:
        """The target and, for each, the cell and the description in it."""
        for i in range(1, 6):
            cell = fields.get(f"related {kind} {i}", "")
            if cell:
                ref = parse_reference(cell)
                target = self.names.get((kind, ref.name))
                if target is not None:
                    yield target, (cell, ref.description or "")
                elif ask:
                    why = f"no {kind} has this name"
                    self.ask(title, f"related {kind}", "", cell, why)


def _texts(kind: NoteType) -> list[tuple[str, str]]:
    columns = {**OWN_COLUMNS[kind], **_COMMON}
    return [(c, attr) for c, attr in columns.items() if attr != "picture"]
