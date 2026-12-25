import json
import re
from collections import Counter
from dataclasses import dataclass, replace
from typing import Any

from uh.dates import short_date
from uh.model import (
    MAX_IMPORTANT,
    TARGET_KINDS,
    Dataset,
    Note,
    NoteType,
    Relation,
    Tag,
    guid_of,
    note_id,
)
from uh.references import Reference, format_reference, parse_reference

TAGS_FILE = "tags.json"
NOTES_FOLDER = "notes/"
KINDS: tuple[NoteType, ...] = ("person", "event", "qa", "cloze", "period")
PERSONAL_KINDS = ("person", "event", "period")
PERSONAL_TARGETS = ("person", "event")

OWN_COLUMNS: dict[NoteType, dict[str, str]] = {
    "person": {
        "name": "name",
        "known for": "known_for",
        "date of birth": "date_start",
        "date of death": "date_end",
        "picture": "picture",
    },
    "event": {
        "name": "name",
        "summary": "summary",
        "start date": "date_start",
        "end date": "date_end",
        "picture": "picture",
    },
    "qa": {"question": "question", "answer": "answer"},
    "cloze": {"text": "text"},
    "period": {
        "name": "name",
        "summary": "summary",
        "start date": "date_start",
        "end date": "date_end",
        "picture": "picture",
    },
}


@dataclass(frozen=True)
class LoadError:
    file: str
    code: str
    message: str


@dataclass(frozen=True)
class LoadErrors:
    errors: tuple[LoadError, ...]


def header_of(kind: NoteType) -> list[str]:
    cols = ["guid", *OWN_COLUMNS[kind]]
    for target in TARGET_KINDS:
        cols += [f"related {target} {i}" for i in range(1, 6)]
        if kind in PERSONAL_KINDS and target in PERSONAL_TARGETS:
            cols += [f"personal related {target} {i}" for i in range(1, 4)]
    return [*cols, "notes", "personal notes", "source & license", "tags"]


def _escape_alt(s: str) -> str:
    return (
        s.replace("&", "&amp;")
        .replace('"', "&quot;")
        .replace("<", "&lt;")
        .replace(">", "&gt;")
    )


def _label(note: Note) -> str:
    return _cell(note, "")


def _parse_label(text: str) -> Reference:
    # The trailing colon makes the parser treat the whole cell as name and dates.
    return parse_reference(text + ":")


def readable_name(note: Note) -> bool:
    """Whether a relation cell with this note as target gives the name back."""
    label = _label(note)
    return (
        parse_reference(f"{label}: x").name == note.name
        and _parse_label(label).name == note.name
    )


def readable_description(target: Note, description: str) -> bool:
    ref = parse_reference(_cell(target, description))
    return (ref.name, ref.description or "") == (target.name, description)


def _cell(target: Note, description: str) -> str:
    start, end = short_date(target.date_start), short_date(target.date_end)
    if target.type == "period" and not end:
        end = "today"
    # "21 February 1916" to "18 December 1916" is one year, so one label.
    one_year = start == end and target.date_start != target.date_end
    return format_reference(
        Reference(
            target.name,
            start or None,
            None if one_year else end or None,
            description or None,
        )
    )


def _snippet(note: Note) -> str:
    plain = re.sub(r"<[^>]*>", "", note.question or note.text).strip()
    return plain[:60] + "…" if len(plain) > 60 else plain


def source_label(note: Note) -> str:
    return _label(note) if note.name else _snippet(note)


def decode(files: dict[str, bytes]) -> Dataset | LoadErrors:
    errors: list[LoadError] = []
    if TAGS_FILE not in files:
        errors.append(LoadError(TAGS_FILE, "missing_file", f"{TAGS_FILE} is missing"))
    tags: list[Tag] = []
    notes: list[Note] = []
    relations: list[Relation] = []
    for file, data in files.items():
        try:
            if file == TAGS_FILE:
                tags = [_tag_of(k, v) for k, v in _object(data).items()]
            else:
                note, outgoing = _note_of(file, _object(data))
                notes.append(note)
                relations += outgoing
        except _FileError as e:
            errors.append(LoadError(file, e.code, str(e)))
    known = {n.guid: n for n in notes}
    # A file with an error is no reason to report each relation to its note too.
    ids = {f.removeprefix(NOTES_FOLDER).removesuffix(".json") for f in files}
    for r in relations:
        if r.target not in known and note_id(r.target) not in ids:
            message = f"no note has the id {note_id(r.target)!r}"
            errors.append(LoadError(path_of(r.source), "unknown_reference", message))
    errors += _target_errors(relations, known)
    if errors:
        return LoadErrors(tuple(errors))
    pairs = {(r.source, r.target) for r in relations}
    # Two branches can each be right: one marks a relation, one adds the reverse.
    relations = [
        replace(r, one_way=r.one_way and (r.target, r.source) not in pairs)
        for r in relations
    ]
    notes.sort(key=lambda n: (KINDS.index(n.type), _title(n).lower(), n.guid))
    place = {n.guid: i for i, n in enumerate(notes)}
    relations.sort(key=lambda r: (not r.important, place[r.source], place[r.target]))
    return Dataset(tuple(notes), tuple(relations), tuple(tags))


def _target_errors(
    relations: list[Relation], known: dict[str, Note]
) -> list[LoadError]:
    """What a card has no place for."""
    out: list[LoadError] = []
    important: Counter[tuple[str, NoteType]] = Counter()
    for r in relations:
        if r.target in known:
            kind = known[r.target].type
            if kind not in TARGET_KINDS:
                message = f"{note_id(r.target)!r} is a {kind}, which cannot be a target"
                out.append(LoadError(path_of(r.source), "bad_target_type", message))
            important[(r.source, kind)] += r.important
    for (source, kind), count in important.items():
        if count > MAX_IMPORTANT:
            message = f"{count} important {kind} relations, at most {MAX_IMPORTANT}"
            out.append(LoadError(path_of(source), "too_many_important", message))
    return out


class _FileError(Exception):
    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code


def _object(data: bytes) -> dict[str, Any]:
    def unique(pairs: list[tuple[str, Any]]) -> dict[str, Any]:
        out = dict(pairs)
        if len(out) != len(pairs):
            twice = next(k for i, (k, _) in enumerate(pairs) if k in dict(pairs[:i]))
            raise _FileError("duplicate_field", f"{twice!r} is there twice")
        return out

    try:
        value = json.loads(data.decode("utf-8-sig"), object_pairs_hook=unique)
    except UnicodeDecodeError as e:
        raise _FileError("bad_encoding", "the file is not UTF-8") from e
    except json.JSONDecodeError as e:
        raise _FileError("bad_json", f"line {e.lineno}: {e.msg}") from e
    if not isinstance(value, dict):
        raise _FileError("bad_value", "the file must have one object {...}")
    return value


def _text(name: str, value: object) -> str:
    if not isinstance(value, str):
        raise _FileError("bad_value", f"{name} must be a text")
    return value


def _flag(name: str, value: object) -> bool:
    if not isinstance(value, bool):
        raise _FileError("bad_value", f"{name} must be true or false")
    return value


def _tag_of(name: str, description: object) -> Tag:
    return Tag(name, _text(name, description))


def _only(value: dict[str, Any], allowed: tuple[str, ...]) -> None:
    for name in value:
        if name not in allowed:
            raise _FileError("unknown_field", f"unknown field {name!r}")


def _list(value: dict[str, Any], name: str) -> list[Any]:
    found = value.get(name, [])
    if not isinstance(found, list):
        raise _FileError("bad_value", f"{name} must be a list")
    return found


def _guid(id_: str, code: str) -> str:
    try:
        guid = guid_of(id_)
    except ValueError as e:
        raise _FileError(code, str(e)) from e
    if not guid or note_id(guid) != id_:
        raise _FileError(code, f"invalid note id: {id_!r}")
    return guid


def path_of(guid: str) -> str:
    return f"{NOTES_FOLDER}{note_id(guid)}.json"


def text_fields(kind: NoteType) -> tuple[str, ...]:
    own = tuple(OWN_COLUMNS[kind].values())
    alt = ("picture_alt",) if "picture" in own else ()
    return (*own, *alt, "notes", "source_license")


def _note_of(file: str, value: dict[str, Any]) -> tuple[Note, list[Relation]]:
    stem = file.removeprefix(NOTES_FOLDER).removesuffix(".json")
    guid = _guid(stem, "bad_file_name")
    kind = next((k for k in KINDS if k == value.get("type")), None)
    if kind is None:
        raise _FileError("bad_type", f"type must be one of {', '.join(KINDS)}")
    fields = text_fields(kind)
    _only(value, ("type", *fields, "tags", "relations"))
    texts = {f: _text(f, value[f]) for f in fields if f in value}
    tags = tuple(_text("tags", t) for t in _list(value, "tags"))
    relations: dict[str, Relation] = {}
    for r in _list(value, "relations"):
        if not isinstance(r, dict):
            raise _FileError("bad_value", "each relation must be an object {...}")
        _only(r, ("target", "description", "important", "one_way"))
        target = _guid(_text("target", r.get("target")), "bad_value")
        if target in relations:
            message = f"two relations to {r['target']!r}"
            raise _FileError("duplicate_relation", message)
        relations[target] = Relation(
            guid,
            target,
            _text("description", r.get("description", "")),
            _flag("important", r.get("important", False)),
            _flag("one_way", r.get("one_way", False)),
        )
    note = Note(guid=guid, type=kind, tags=tags, **texts)
    return note, list(relations.values())


def encode(dataset: Dataset) -> dict[str, bytes]:
    tags = sorted(dataset.tags, key=lambda t: t.name)
    out = {TAGS_FILE: _json({t.name: t.description for t in tags})}
    for note in dataset.notes:
        value: dict[str, Any] = {"type": note.type}
        value |= {f: getattr(note, f) for f in text_fields(note.type)}
        value["tags"] = sorted(note.tags)
        # By target: two branches that each add one seldom meet at the same place.
        value["relations"] = [
            _filled(
                {
                    "target": note_id(r.target),
                    "description": r.description,
                    "important": r.important,
                    "one_way": r.one_way,
                }
            )
            for r in sorted(
                dataset.outgoing(note.guid), key=lambda r: note_id(r.target)
            )
        ]
        out[path_of(note.guid)] = _json(_filled(value))
    return out


def _filled(value: dict[str, Any]) -> dict[str, Any]:
    return {k: v for k, v in value.items() if v}


def _json(value: dict[str, Any]) -> bytes:
    return (json.dumps(value, indent=2, ensure_ascii=False) + "\n").encode()


def _title(note: Note) -> str:
    return note.name or note.question or note.text


def _ends(rel: Relation, dataset: Dataset) -> tuple[Note, Note]:
    source, target = dataset.note(rel.source), dataset.note(rel.target)
    if source is None or target is None:
        raise ValueError(
            f"relation {rel.source!r} -> {rel.target!r} refers to an unknown note"
        )
    if target.type not in TARGET_KINDS:
        raise ValueError(f"relation target {rel.target!r} is a {target.type}")
    return source, target


def row_of(note: Note, dataset: Dataset) -> dict[str, str]:
    row = dict.fromkeys(header_of(note.type), "")
    row["guid"] = note.guid
    for col, attr in OWN_COLUMNS[note.type].items():
        if attr == "picture":
            row[col] = _picture_cell(note)
        else:
            row[col] = getattr(note, attr)
    row["notes"] = note.notes
    row["source & license"] = note.source_license
    row["tags"] = ", ".join(sorted(note.tags))
    anki = [
        (_ends(r, dataset)[1], r) for r in dataset.outgoing(note.guid) if r.important
    ]
    for target_kind in TARGET_KINDS:
        chosen = sorted(
            (pair for pair in anki if pair[0].type == target_kind),
            key=lambda pair: pair[0].name.lower(),
        )
        if len(chosen) > MAX_IMPORTANT:
            raise ValueError(
                f"{note.guid!r} has more than {MAX_IMPORTANT} important "
                f"{target_kind} relations"
            )
        for i, (target, rel) in enumerate(chosen, start=1):
            row[f"related {target_kind} {i}"] = _cell(target, rel.description)
    return row


def _picture_cell(note: Note) -> str:
    if not note.picture:
        return ""
    alt = f' alt="{_escape_alt(note.picture_alt)}"' if note.picture_alt else ""
    return f'<img{alt} src="{_escape_alt(note.picture)}">'
