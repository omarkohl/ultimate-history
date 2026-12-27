"""A draft: changed fields on top of the published notes, for one person."""

from collections.abc import Callable, Iterator, Mapping
from dataclasses import dataclass, field, replace
from typing import Any

from uh.changeset import (
    Changeset,
    Result,
    editable,
    fields_of,
    steps_between,
    without_alt,
)
from uh.codec import translatable
from uh.model import (
    LANGUAGES,
    Dataset,
    Language,
    Note,
    Relation,
    Translation,
    guid_of,
    note_id,
)
from uh.validation import extension_of, image_name

NOTE = "note"
PICTURE = "picture"
RELATION = "relation."
TRANSLATED = ("translations", "checked")

type HashOf = Callable[[Note], str]


@dataclass(frozen=True)
class Key:
    """What a change is about: a field, a relation, or the note as a whole."""

    guid: str
    field: str
    target: str = ""

    def __str__(self) -> str:
        end = RELATION + note_id(self.target) if self.target else self.field
        return f"{note_id(self.guid)}.{end}"

    @classmethod
    def parse(cls, text: str) -> "Key":
        note, _, name = text.partition(".")
        if name.startswith(RELATION):
            target = guid_of(name.removeprefix(RELATION))
            return cls(guid_of(note), RELATION, target)
        return cls(guid_of(note), name)


@dataclass(frozen=True)
class Change:
    old: Any
    new: Any


type Changes = Mapping[Key, Change]


@dataclass(frozen=True)
class View:
    """The published notes with a draft on top."""

    dataset: Dataset
    uploads: dict[str, str] = field(default_factory=dict)
    hashes: dict[str, str] = field(default_factory=dict)
    blocked: frozenset[Key] = frozenset()


def view_of(published: Dataset, changes: Changes) -> View:
    if not changes:
        return View(published)
    notes = {n.guid: n for n in published.notes}
    relations = {(r.source, r.target): r for r in published.relations}
    uploads: dict[str, str] = {}
    hashes: dict[str, str] = {}
    blocked: set[Key] = set()
    for key, change in changes.items():
        if key.field == NOTE and change.new is None:
            notes.pop(key.guid, None)
        elif key.field == NOTE:
            notes[key.guid] = _note_from(key.guid, change.new)
    # A new picture takes the description of the old one away, so it comes first.
    for key, change in sorted(changes.items(), key=lambda c: c[0].field != PICTURE):
        note = notes.get(key.guid)
        if key.field in (NOTE, RELATION):
            continue
        if note is None or (key.field.endswith("picture_alt") and not note.picture):
            blocked.add(key)
        elif key.field == PICTURE and change.new is None:
            notes[key.guid] = replace(without_alt(note), picture="")
        elif key.field == PICTURE:
            upload = change.new["upload"]
            uploads[key.guid] = upload
            hashes[key.guid] = change.new["hash"]
            notes[key.guid] = replace(
                without_alt(note), picture=upload, picture_alt=change.new["alt"]
            )
        else:
            notes[key.guid] = _with(note, key.field, change.new)
    for guid in {k.guid for k in changes} & notes.keys():
        note = notes[guid]
        if note.picture:
            name = image_name(note, extension_of(note.picture).lower())
            notes[guid] = replace(note, picture=name)
    relations = {k: r for k, r in relations.items() if notes.keys() >= set(k)}
    for key, change in changes.items():
        if key.field != RELATION:
            continue
        if key.guid not in notes or key.target not in notes:
            blocked.add(key)
        elif change.new is None:
            relations.pop((key.guid, key.target), None)
        else:
            relations[(key.guid, key.target)] = Relation(
                key.guid, key.target, **change.new
            )
    dataset = replace(
        published, notes=tuple(notes.values()), relations=tuple(relations.values())
    )
    return View(dataset, uploads, hashes, frozenset(blocked))


def after(view: View, result: Result, hash_of_upload: Callable[[str], str]) -> View:
    """The view after an edit was applied to it."""
    owner = {n.picture: n.guid for n in result.dataset.notes if n.picture}
    uploads = {g: u for g, u in view.uploads.items() if g in owner.values()}
    hashes = {g: view.hashes[g] for g in uploads}
    for action in result.media:
        if action.kind == "write":
            guid = owner[action.name]
            uploads[guid] = action.upload_id
            hashes[guid] = hash_of_upload(action.upload_id)
    return View(result.dataset, uploads, hashes, view.blocked)


def changes_between(
    published: Dataset, view: View, before: Changes, hash_of: HashOf
) -> dict[Key, Change]:
    """Keeps the old value that an earlier edit saw: later it shows a conflict."""
    out = {k: before[k] for k in view.blocked if k in before}
    for key, current, new in _differences(published, view, hash_of):
        old = before[key].old if key in before else current
        out[key] = Change(old, new)
    return out


def published_value(published: Dataset, key: Key, hash_of: HashOf) -> Any:
    note = published.note(key.guid)
    if note is None:
        return None
    if key.field == RELATION:
        found = (r for r in published.outgoing(key.guid) if r.target == key.target)
        return next((_relation_value(r) for r in found), None)
    if key.field == NOTE:
        return _record(published, note)
    if key.field == PICTURE:
        return _picture_value(note, hash_of)
    return _value(note, key.field)


def is_settled(change: Change, current: Any) -> bool:
    """Somebody else published the same."""
    return bool(_plain(change.new) == _plain(current))


def is_conflict(change: Change, current: Any) -> bool:
    return bool(_plain(current) not in (_plain(change.old), _plain(change.new)))


def needs(key: Key, new_note: str) -> bool:
    return new_note in (key.guid, key.target)


def to_changeset(published: Dataset, view: View) -> Changeset:
    removed = {
        n.guid
        for n in published.notes
        if n.picture and (m := view.dataset.note(n.guid)) and not m.picture
    }
    return steps_between(published, view.dataset, view.uploads, removed)


def _differences(
    published: Dataset, view: View, hash_of: HashOf
) -> Iterator[tuple[Key, Any, Any]]:
    for old in published.notes:
        if view.dataset.note(old.guid) is None:
            yield Key(old.guid, NOTE), _record(published, old), None
    for note in view.dataset.notes:
        before = published.note(note.guid)
        if before is None:
            yield Key(note.guid, NOTE), None, _note_value(note)
        else:
            yield from _field_differences(before, note)
        yield from _picture_difference(before, note, view, hash_of)
    old_relations = {(r.source, r.target): r for r in published.relations}
    new_relations = {(r.source, r.target): r for r in view.dataset.relations}
    for pair in {**old_relations, **new_relations}:
        if any(view.dataset.note(guid) is None for guid in pair):
            continue
        was, now = old_relations.get(pair), new_relations.get(pair)
        if was != now:
            key = Key(pair[0], RELATION, pair[1])
            yield key, was and _relation_value(was), now and _relation_value(now)


def _field_differences(before: Note, note: Note) -> Iterator[tuple[Key, Any, Any]]:
    for name in (*fields_of(note.type), *_translated(note)):
        old, new = _value(before, name), _value(note, name)
        if old != new:
            yield Key(note.guid, name), old, new
    if set(before.tags) != set(note.tags):
        yield Key(note.guid, "tags"), sorted(before.tags), sorted(note.tags)


def _translated(note: Note) -> Iterator[str]:
    for language in LANGUAGES:
        for name in translatable(note.type):
            yield from (f"{part}.{language}.{name}" for part in TRANSLATED)


def _parts(name: str) -> tuple[str, Language, str]:
    part, language, text = name.split(".")
    return part, next(k for k in LANGUAGES if k == language), text


def _value(note: Note, name: str) -> Any:
    """`name` is a field, or a translation such as `translations.de.name`."""
    if "." in name:
        part, language, text = _parts(name)
        found = note.translations.get(language, Translation())
        return (found.texts if part == "translations" else found.checked).get(text, "")
    value = getattr(note, name)
    return sorted(value) if name == "tags" else value


def _with(note: Note, name: str, value: Any) -> Note:
    if "." not in name:
        new = tuple(value) if name == "tags" else value
        return replace(note, **dict[str, Any]({name: new}))
    part, language, text = _parts(name)
    found = note.translations.get(language, Translation())
    attribute = "texts" if part == "translations" else "checked"
    values = {**getattr(found, attribute), text: value}
    filled = {k: v for k, v in values.items() if v}
    changed = replace(found, **dict[str, Any]({attribute: filled}))
    return replace(note, translations={**note.translations, language: changed})


def _picture_difference(
    before: Note | None, note: Note, view: View, hash_of: HashOf
) -> Iterator[tuple[Key, Any, Any]]:
    old = _picture_value(before, hash_of) if before and before.picture else None
    upload = view.uploads.get(note.guid)
    if upload:
        new = {"hash": view.hashes[note.guid], "alt": note.picture_alt}
        if old is None or old["hash"] != new["hash"]:
            yield Key(note.guid, PICTURE), old, {**new, "upload": upload}
            return
    elif not note.picture:
        if old is not None:
            yield Key(note.guid, PICTURE), old, None
        return
    if before and before.picture_alt != note.picture_alt:
        yield Key(note.guid, "picture_alt"), before.picture_alt, note.picture_alt


def _plain(value: Any) -> Any:
    if isinstance(value, dict):
        gone = {"upload"} | {k for k in TRANSLATED if not value.get(k)}
        return {k: v for k, v in value.items() if k not in gone}
    return value


def _picture_value(note: Note, hash_of: HashOf) -> dict[str, Any] | None:
    if not note.picture:
        return None
    return {"hash": hash_of(note), "alt": note.picture_alt}


def _relation_value(r: Relation) -> dict[str, Any]:
    return {
        "description": r.description,
        "important": r.important,
        "one_way": r.one_way,
        "translations": r.translations,
        "checked": r.checked,
    }


def _note_value(note: Note) -> dict[str, Any]:
    fields = {f: v for f, v in editable(note).items() if f != "picture_alt"}
    translations = {
        k: {"guid": t.guid, "texts": t.texts, "checked": t.checked}
        for k, t in note.translations.items()
    }
    value = {"type": note.type, **fields, "tags": sorted(note.tags)}
    return {**value, "translations": translations}


def _record(ds: Dataset, note: Note) -> dict[str, Any]:
    """All that a deletion takes away, so that a newer change of it is noticed."""
    pairs = [r for r in ds.relations if note.guid in (r.source, r.target)]
    linked = sorted([r.source, r.target, r.description] for r in pairs)
    return {**_note_value(note), "relations": linked}


def _note_from(guid: str, value: dict[str, Any]) -> Note:
    fields = {k: v for k, v in value.items() if k != "relations"}
    fields["tags"] = tuple(value["tags"])
    found = value.get("translations", {})
    fields["translations"] = {k: Translation(**t) for k, t in found.items()}
    return Note(guid=guid, **fields)
