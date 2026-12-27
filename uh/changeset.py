from collections.abc import Callable
from dataclasses import dataclass, replace
from typing import Annotated, Any, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

from uh.codec import source_label, translatable
from uh.model import (
    LANGUAGES,
    MAX_IMPORTANT,
    TARGET_KINDS,
    Dataset,
    Language,
    Note,
    NoteType,
    Relation,
    Translation,
    note_id,
    text_hash,
)
from uh.validation import (
    IMAGE_EXTENSIONS,
    extension_of,
    image_name,
    validate_data,
    with_guids,
)

COMMON_FIELDS = ("notes", "source_license")
FIELDS: dict[NoteType, tuple[str, ...]] = {
    "person": ("name", "known_for", "date_start", "date_end"),
    "event": ("name", "summary", "date_start", "date_end"),
    "qa": ("question", "answer"),
    "cloze": ("text",),
    "period": ("name", "summary", "date_start", "date_end"),
}


type Texts = dict[Language, dict[str, str]]
type Marks = dict[Language, dict[str, bool]]


class NoteRef(BaseModel):
    model_config = ConfigDict(
        json_schema_extra={"examples": [{"guid": "ABC123"}, {"ref": "new1"}]}
    )

    guid: str | None = None
    ref: str | None = None

    @model_validator(mode="after")
    def exactly_one(self) -> "NoteRef":
        if (self.guid is None) == (self.ref is None):
            raise ValueError("a note reference needs exactly one of guid and ref")
        return self


class CreateNote(BaseModel):
    model_config = ConfigDict(
        json_schema_extra={
            "examples": [
                {
                    "op": "create_note",
                    "ref": "new1",
                    "type": "person",
                    "fields": {
                        "name": "Test Person A",
                        "known_for": "An obviously fake example",
                        "date_start": "1800",
                        "date_end": "1850",
                    },
                    "tags": ["UH::Period::19th_Century", "UH::Region::Europe"],
                    "translations": {"de": {"name": "Testperson A"}},
                }
            ]
        }
    )

    op: Literal["create_note"]
    ref: str | None = None
    guid: str | None = None
    type: NoteType
    fields: dict[str, str] = {}
    tags: list[str] = []
    translations: Texts = {}
    checked: Marks = {}
    guids: dict[Language, str] = {}


class UpdateNote(BaseModel):
    model_config = ConfigDict(
        json_schema_extra={
            "examples": [
                {
                    "op": "update_note",
                    "note": {"guid": "ABC123"},
                    "version": "0123456789abcdef",
                    "fields": {"known_for": "A corrected fact"},
                    "translations": {"de": {"known_for": "Eine Korrektur"}},
                    "checked": {"es": {"known_for": True}},
                }
            ]
        }
    )

    op: Literal["update_note"]
    note: NoteRef
    version: str | None = None
    fields: dict[str, str] = {}
    tags: list[str] | None = None
    translations: Texts = {}
    checked: Marks = {}


class DeleteNote(BaseModel):
    model_config = ConfigDict(
        json_schema_extra={
            "examples": [
                {
                    "op": "delete_note",
                    "note": {"guid": "ABC123"},
                    "version": "0123456789abcdef",
                    "force": False,
                }
            ]
        }
    )

    op: Literal["delete_note"]
    note: NoteRef
    version: str | None = None
    force: bool = False


class SetRelation(BaseModel):
    model_config = ConfigDict(
        json_schema_extra={
            "examples": [
                {
                    "op": "set_relation",
                    "source": {"ref": "new1"},
                    "target": {"guid": "ABC123"},
                    "description": "why the target matters to the source",
                    "reverse_description": "optional, creates the other direction",
                    "translations": {"de": "warum das Ziel wichtig ist"},
                }
            ]
        }
    )

    op: Literal["set_relation"]
    source: NoteRef
    target: NoteRef
    description: str
    important: bool | None = None
    one_way: bool | None = None
    reverse_description: str | None = None
    translations: dict[Language, str] = {}
    checked: dict[Language, bool] = {}


class DeleteRelation(BaseModel):
    model_config = ConfigDict(
        json_schema_extra={
            "examples": [
                {
                    "op": "delete_relation",
                    "source": {"guid": "ABC123"},
                    "target": {"guid": "DEF456"},
                }
            ]
        }
    )

    op: Literal["delete_relation"]
    source: NoteRef
    target: NoteRef


class SetPicture(BaseModel):
    model_config = ConfigDict(
        json_schema_extra={
            "examples": [
                {
                    "op": "set_picture",
                    "note": {"guid": "ABC123"},
                    "upload_id": "0123456789abcdef.png",
                    "alt": "Describe the picture",
                    "alt_translations": {"de": "Beschreibe das Bild"},
                }
            ]
        }
    )

    op: Literal["set_picture"]
    note: NoteRef
    upload_id: str
    alt: str = ""
    alt_translations: dict[Language, str] = {}


class RemovePicture(BaseModel):
    model_config = ConfigDict(
        json_schema_extra={
            "examples": [{"op": "remove_picture", "note": {"guid": "ABC123"}}]
        }
    )

    op: Literal["remove_picture"]
    note: NoteRef


Op = Annotated[
    CreateNote
    | UpdateNote
    | DeleteNote
    | SetRelation
    | DeleteRelation
    | SetPicture
    | RemovePicture,
    Field(discriminator="op"),
]


class Changeset(BaseModel):
    actor: str = "local"
    dry_run: bool = False
    ops: list[Op]


@dataclass(frozen=True)
class ChangeError:
    op: int
    field: str
    code: str
    message: str
    guid: str = ""


@dataclass(frozen=True)
class Errors:
    errors: tuple[ChangeError, ...]


@dataclass(frozen=True)
class MediaAction:
    kind: Literal["write", "delete", "rename"]
    name: str
    new_name: str = ""
    upload_id: str = ""
    keep_as: str = ""


@dataclass(frozen=True)
class Result:
    dataset: Dataset
    created: dict[str, str]
    relations: tuple[Relation, ...]
    versions: dict[str, str]
    media: tuple[MediaAction, ...]
    inverse: Changeset
    dry_run: bool


class _Run:
    def __init__(self, dataset: Dataset, new_guid: Callable[[], str]) -> None:
        self.orig = dataset
        self.new_guid = new_guid
        self.notes = {n.guid: n for n in dataset.notes}
        self.rels = {(r.source, r.target): r for r in dataset.relations}
        self.refs: dict[str, str] = {}
        self.uploads: dict[str, str] = {}
        self.touched: dict[str, int] = {}
        self.set_results: list[tuple[str, str]] = []
        self.errors: list[ChangeError] = []
        self.idx = 0

    def fail(self, field: str, code: str, message: str, guid: str = "") -> None:
        self.errors.append(ChangeError(self.idx, field, code, message, guid))

    def touch(self, guid: str) -> None:
        self.touched[guid] = self.idx

    def resolve(self, ref: NoteRef, field: str) -> str | None:
        if ref.ref is not None:
            guid = self.refs.get(ref.ref)
            if guid is None:
                self.fail(
                    field, "unknown_ref", f"no note was created with ref {ref.ref!r}"
                )
            elif guid not in self.notes:
                self.fail(field, "unknown_note", f"note {ref.ref!r} was deleted")
                return None
            return guid
        if ref.guid not in self.notes:
            self.fail(field, "unknown_note", f"no note with guid {ref.guid!r}")
            return None
        return ref.guid

    def check_version(self, ref: NoteRef, guid: str, version: str | None) -> bool:
        if ref.ref is not None or self.orig.note(guid) is None:
            return True
        if version is None:
            self.fail("version", "version_required", "version is required")
            return False
        if version != self.orig.version(guid):
            self.fail(
                "version", "version_conflict", "the note changed since it was read"
            )
            return False
        return True

    def valid_fields(
        self, kind: NoteType, fields: dict[str, str], allowed: tuple[str, ...]
    ) -> bool:
        bad = sorted(set(fields) - set(allowed))
        for name in bad:
            self.fail(
                f"fields.{name}", "unknown_field", f"{kind} has no field {name!r}"
            )
        return not bad

    def free_slots(self, source: str, kind: str, skip: str) -> int:
        used = sum(
            1
            for (s, t), r in self.rels.items()
            if s == source and r.important and self.notes[t].type == kind and t != skip
        )
        return MAX_IMPORTANT - used

    def run(self, op: Op) -> None:
        match op:
            case CreateNote():
                self.create(op)
            case UpdateNote():
                self.update(op)
            case DeleteNote():
                self.delete(op)
            case SetRelation():
                self.set_relation(op)
            case DeleteRelation():
                self.delete_relation(op)
            case SetPicture():
                self.set_picture(op)
            case RemovePicture():
                self.remove_picture(op)

    def create(self, op: CreateNote) -> None:
        if op.ref is not None and op.ref in self.refs:
            self.fail("ref", "duplicate_ref", f"ref {op.ref!r} is used twice")
            return
        if op.guid is not None and op.guid in self.notes:
            self.fail("guid", "duplicate_guid", f"guid {op.guid!r} exists")
            return
        if not self.valid_fields(op.type, op.fields, fields_of(op.type)):
            return
        guid = op.guid or self.new_guid()
        note = Note(
            guid=guid,
            type=op.type,
            tags=tuple(op.tags),
            translations={k: Translation(v) for k, v in op.guids.items()},
            **op.fields,
        )
        if (done := self.translate(note, op.translations, op.checked)) is None:
            return
        self.notes[guid] = with_guids(done, self.new_guid)
        if op.ref is not None:
            self.refs[op.ref] = guid
        self.touch(guid)

    def update(self, op: UpdateNote) -> None:
        guid = self.resolve(op.note, "note")
        if guid is None or not self.check_version(op.note, guid, op.version):
            return
        note = self.notes[guid]
        if not self.valid_fields(note.type, op.fields, tuple(editable(note))):
            return
        if op.tags is not None:
            note = replace(note, tags=tuple(op.tags))
        cleared = {f for f, v in op.fields.items() if not v and getattr(note, f)}
        note = replace(without_texts(note, cleared), **dict[str, Any](op.fields))
        if (done := self.translate(note, op.translations, op.checked)) is None:
            return
        self.notes[guid] = done
        self.touch(guid)

    def translate(self, note: Note, texts: Texts, checked: Marks) -> Note | None:
        languages = dict(note.translations)
        ok = True
        for language in dict.fromkeys((*texts, *checked)):
            new, marks = texts.get(language, {}), checked.get(language, {})
            for name in sorted({*new, *marks} - set(translatable(note.type))):
                msg = f"{name!r} of a {note.type} has no translation"
                self.fail(f"translations.{language}.{name}", "unknown_field", msg)
                ok = False
            if ok:
                old = languages.get(language, Translation())
                kept = {f: h for f, h in old.checked.items() if f not in new}
                marked = {
                    f: text_hash(getattr(note, f)) for f, on in marks.items() if on
                }
                left = {f: h for f, h in kept.items() if f not in marks}
                languages[language] = replace(
                    old, texts={**old.texts, **new}, checked={**left, **marked}
                )
        return replace(note, translations=languages) if ok else None

    def delete(self, op: DeleteNote) -> None:
        guid = self.resolve(op.note, "note")
        if guid is None or not self.check_version(op.note, guid, op.version):
            return
        incoming = [k for k in self.rels if k[1] == guid and k[0] != guid]
        if incoming and not op.force:
            msg = f"{len(incoming)} relations point to this note; use force"
            self.fail("note", "has_incoming_relations", msg)
            return
        for key in [k for k in self.rels if guid in k]:
            self.touch(key[0])
            del self.rels[key]
        del self.notes[guid]
        self.uploads.pop(guid, None)
        self.touched.pop(guid, None)

    def set_relation(self, op: SetRelation) -> None:
        source = self.resolve(op.source, "source")
        target = self.resolve(op.target, "target")
        if source is None or target is None:
            return
        before = self.rels.get((source, target))
        ok = self.put_relation(
            source, target, op.description, op.important, ("target", "important")
        )
        if ok and op.one_way is not None:
            rel = self.rels[(source, target)]
            self.rels[(source, target)] = replace(rel, one_way=op.one_way)
        if ok:
            rel = self.rels[(source, target)]
            cleared = before and before.description and not op.description
            texts = {} if cleared else rel.translations
            marks = {k: h for k, h in rel.checked.items() if k not in op.translations}
            for language, on in op.checked.items():
                marks.pop(language, None)
                if on:
                    marks[language] = text_hash(rel.description)
            self.rels[(source, target)] = replace(
                rel, translations={**texts, **op.translations}, checked=marks
            )
        if ok and op.one_way:
            back = (target, source) in self.rels or op.reverse_description is not None
            if back:
                msg = "a relation with a reverse relation cannot be one-way"
                self.fail("one_way", "has_reverse", msg)
                return
        if ok and op.reverse_description is not None:
            self.put_relation(
                target,
                source,
                op.reverse_description,
                None,
                ("source", "reverse_description"),
            )

    def put_relation(
        self,
        source: str,
        target: str,
        description: str,
        important: bool | None,
        fields: tuple[str, str],
    ) -> bool:
        kind = self.notes[target].type
        if source == target:
            self.fail(fields[0], "self_relation", "note relates to itself")
            return False
        if kind not in TARGET_KINDS:
            msg = f"{source_label(self.notes[target])} is a {kind}, "
            self.fail(
                fields[0],
                "bad_target_type",
                msg + "only persons, events and periods can be related",
                target,
            )
            return False
        existing = self.rels.get((source, target))
        free = self.free_slots(source, kind, skip=target) > 0
        if important is None:
            important = existing.important if existing else free
        if important and not free:
            name = source_label(self.notes[source])
            msg = f"{name} already has {MAX_IMPORTANT} important {kind} relations"
            self.fail(fields[1], "no_free_slot", msg, source)
            return False
        one_way = existing.one_way if existing else False
        old = existing or Relation(source, target)
        self.rels[(source, target)] = replace(
            old, description=description, important=important, one_way=one_way
        )
        back = self.rels.get((target, source))
        if back and back.one_way:
            self.rels[(target, source)] = replace(back, one_way=False)
        self.set_results.append((source, target))
        self.touch(source)
        return True

    def delete_relation(self, op: DeleteRelation) -> None:
        source = self.resolve(op.source, "source")
        target = self.resolve(op.target, "target")
        if source is None or target is None:
            return
        if (source, target) not in self.rels:
            self.fail("target", "unknown_relation", "no such relation")
            return
        del self.rels[(source, target)]
        self.touch(source)

    def set_picture(self, op: SetPicture) -> None:
        guid = self.resolve(op.note, "note")
        if guid is None:
            return
        ext = extension_of(op.upload_id)
        if ext not in IMAGE_EXTENSIONS:
            self.fail(
                "upload_id", "bad_upload", f"upload must end in {IMAGE_EXTENSIONS}"
            )
            return
        note = self.notes[guid]
        if note.type not in TARGET_KINDS:
            msg = "only persons, events and periods have pictures"
            self.fail("note", "bad_picture_target", msg)
            return
        note = replace(
            without_alt(note), picture=image_name(note, ext), picture_alt=op.alt
        )
        alt: Texts = {k: {"picture_alt": v} for k, v in op.alt_translations.items()}
        self.notes[guid] = self.translate(note, alt, {}) or note
        self.uploads[guid] = op.upload_id
        self.touch(guid)

    def remove_picture(self, op: RemovePicture) -> None:
        guid = self.resolve(op.note, "note")
        if guid is None:
            return
        if not self.notes[guid].picture:
            self.fail("note", "no_picture", "note has no picture")
            return
        self.notes[guid] = replace(without_alt(self.notes[guid]), picture="")
        self.uploads.pop(guid, None)
        self.touch(guid)

    def finish(self) -> Dataset:
        for guid, note in self.notes.items():
            if note.picture:
                expected = image_name(note, extension_of(note.picture).lower())
                if expected != note.picture:
                    self.notes[guid] = replace(note, picture=expected)
            self.notes[guid] = _tidy(self.notes[guid])
        order = [n.guid for n in self.orig.notes if n.guid in self.notes]
        order += [g for g in self.notes if g not in set(order)]
        return replace(
            self.orig,
            notes=tuple(self.notes[g] for g in order),
            relations=tuple(_tidy_relation(r) for r in self.rels.values()),
        )

    def media(self, final: Dataset) -> tuple[tuple[MediaAction, ...], dict[str, str]]:
        deletes: list[MediaAction] = []
        renames: list[MediaAction] = []
        writes: list[MediaAction] = []
        kept: dict[str, str] = {}
        for old in self.orig.notes:
            if not old.picture:
                continue
            new = final.note(old.guid)
            lost = new is None or not new.picture or old.guid in self.uploads
            if lost:
                kept[old.guid] = (
                    note_id(self.new_guid()) + extension_of(old.picture).lower()
                )
            if (
                new is None
                or not new.picture
                or (old.guid in self.uploads and new.picture != old.picture)
            ):
                deletes.append(
                    MediaAction("delete", old.picture, keep_as=kept[old.guid])
                )
            elif new.picture != old.picture:
                renames.append(MediaAction("rename", old.picture, new.picture))
        for guid, upload in self.uploads.items():
            note = final.note(guid)
            assert note is not None
            same_file = self.orig.note(guid)
            overwrite = same_file is not None and same_file.picture == note.picture
            writes.append(
                MediaAction(
                    "write",
                    note.picture,
                    upload_id=upload,
                    keep_as=kept[guid] if overwrite else "",
                )
            )
        return (*deletes, *renames, *writes), kept


def apply(
    dataset: Dataset, changeset: Changeset, new_guid: Callable[[], str]
) -> Result | Errors:
    run = _Run(dataset, new_guid)
    for run.idx, op in enumerate(changeset.ops):
        run.run(op)
    final = run.finish()
    found = validate_data(final)
    for err in found:
        if err.guid in run.touched:
            run.idx = run.touched[err.guid]
            run.fail(err.field, err.code, err.message)
    if found and not run.errors:
        known = set(validate_data(dataset))
        for err in found:
            if err not in known:
                run.fail(err.field, err.code, err.message, err.guid)
    if run.errors:
        return Errors(tuple(run.errors))
    media, kept = run.media(final)
    return Result(
        dataset=final,
        created=dict(run.refs),
        relations=tuple(final_rel(final, s, t) for s, t in run.set_results),
        versions={g: final.version(g) for g in run.touched if final.note(g)},
        media=media,
        inverse=steps_between(final, dataset, kept, set(run.uploads)),
        dry_run=changeset.dry_run,
    )


def final_rel(final: Dataset, source: str, target: str) -> Relation:
    return next(r for r in final.relations if (r.source, r.target) == (source, target))


def fields_of(kind: NoteType) -> tuple[str, ...]:
    return (*FIELDS[kind], *COMMON_FIELDS)


def editable(note: Note) -> dict[str, str]:
    """The description of a picture is editable only while there is a picture."""
    picture = ("picture_alt",) if note.picture else ()
    return {f: getattr(note, f) for f in (*fields_of(note.type), *picture)}


def without_texts(note: Note, fields: set[str]) -> Note:
    """Without the translations of these fields."""

    def rest(texts: dict[str, str]) -> dict[str, str]:
        return {f: t for f, t in texts.items() if f not in fields}

    left = {
        k: replace(t, texts=rest(t.texts), checked=rest(t.checked))
        for k, t in note.translations.items()
    }
    return replace(note, translations=left)


def without_alt(note: Note) -> Note:
    """A description belongs to one picture, and so do its translations."""
    return replace(without_texts(note, {"picture_alt"}), picture_alt="")


def alt_translations(note: Note) -> dict[Language, str]:
    found = {k: note.translations.get(k, Translation()) for k in LANGUAGES}
    return {
        k: t.texts["picture_alt"] for k, t in found.items() if "picture_alt" in t.texts
    }


def _tidy(note: Note) -> Note:
    """Without empty translations, and without marks that compare with nothing."""
    out: dict[Language, Translation] = {}
    for language, t in note.translations.items():
        texts = {f: v for f, v in t.texts.items() if v}
        marks = {f: h for f, h in t.checked.items() if f in texts and getattr(note, f)}
        same = texts == t.texts and marks == t.checked
        out[language] = t if same else replace(t, texts=texts, checked=marks)
    return note if out == note.translations else replace(note, translations=out)


def _tidy_relation(r: Relation) -> Relation:
    texts = {k: v for k, v in r.translations.items() if v}
    marks = {k: h for k, h in r.checked.items() if k in texts and r.description}
    same = texts == r.translations and marks == r.checked
    return r if same else replace(r, translations=texts, checked=marks)


def _text_changes(now: Note, goal: Note, *, alt: bool) -> tuple[Texts, Marks]:
    """The translations and marks that make `goal` from `now`."""
    texts: Texts = {}
    marks: Marks = {}
    for language in LANGUAGES:
        a = now.translations.get(language, Translation())
        b = goal.translations.get(language, Translation())
        for f in translatable(goal.type):
            if f == "picture_alt" and not alt:
                continue
            cleared = getattr(now, f) and not getattr(goal, f)
            if a.texts.get(f, "") != b.texts.get(f, "") or cleared:
                texts.setdefault(language, {})[f] = b.texts.get(f, "")
            on = b.checked.get(f) == text_hash(getattr(goal, f))
            again = on and f in texts.get(language, {})
            if a.checked.get(f) != b.checked.get(f) or again:
                marks.setdefault(language, {})[f] = on
    return texts, marks


def steps_between(
    start: Dataset, goal: Dataset, uploads: dict[str, str], no_picture: set[str]
) -> Changeset:
    """`uploads` are the pictures to set, `no_picture` the notes to take one from."""
    old_rels = {(r.source, r.target): r for r in goal.relations}
    new_rels = {(r.source, r.target): r for r in start.relations}
    ops: list[Any] = []
    for s, t in new_rels.keys() - old_rels.keys():
        ops.append(
            DeleteRelation(
                op="delete_relation", source=NoteRef(guid=s), target=NoteRef(guid=t)
            )
        )
    for note in start.notes:
        if goal.note(note.guid) is None:
            ops.append(
                DeleteNote(
                    op="delete_note",
                    note=NoteRef(guid=note.guid),
                    version=start.version(note.guid),
                    force=True,
                )
            )
    for note in goal.notes:
        if start.note(note.guid) is None:
            empty = Note(note.guid, note.type)
            texts, marks = _text_changes(empty, note, alt=False)
            ops.append(
                CreateNote(
                    op="create_note",
                    guid=note.guid,
                    type=note.type,
                    fields={f: getattr(note, f) for f in fields_of(note.type)},
                    tags=list(note.tags),
                    translations=texts,
                    checked=marks,
                    guids={k: note.translations[k].guid for k in note.translations},
                )
            )
    for note in goal.notes:
        current = start.note(note.guid)
        if current is None or current == note:
            continue
        texts, marks = _text_changes(current, note, alt=note.guid not in uploads)
        now = editable(current)
        fields = {k: v for k, v in editable(note).items() if k in now and now[k] != v}
        tags = list(note.tags) if note.tags != current.tags else None
        if fields or tags is not None or texts or marks:
            ops.append(
                UpdateNote(
                    op="update_note",
                    note=NoteRef(guid=note.guid),
                    version=start.version(note.guid),
                    fields=fields,
                    tags=tags,
                    translations=texts,
                    checked=marks,
                )
            )
    for note in goal.notes:
        if note.guid in uploads:
            ops.append(
                SetPicture(
                    op="set_picture",
                    note=NoteRef(guid=note.guid),
                    upload_id=uploads[note.guid],
                    alt=note.picture_alt,
                    alt_translations=alt_translations(note),
                )
            )
        elif note.guid in no_picture and start.note(note.guid) is not None:
            ops.append(RemovePicture(op="remove_picture", note=NoteRef(guid=note.guid)))
    restore = [r for k, r in old_rels.items() if new_rels.get(k) != r]
    restore.sort(key=lambda r: r.important)
    for r in restore:
        ops.append(
            SetRelation(
                op="set_relation",
                source=NoteRef(guid=r.source),
                target=NoteRef(guid=r.target),
                description=r.description,
                important=r.important,
                one_way=r.one_way,
                translations={k: r.translations.get(k, "") for k in LANGUAGES},
                checked={
                    k: h == text_hash(r.description) for k, h in r.checked.items()
                },
            )
        )
    return Changeset(ops=ops)
