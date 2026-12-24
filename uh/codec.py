import csv
import difflib
import re
from collections.abc import Callable, Sequence
from dataclasses import dataclass, replace

from uh.dates import short_date
from uh.model import (
    MAX_IMPORTANT,
    TARGET_KINDS,
    Dataset,
    Note,
    NoteType,
    Relation,
    Tag,
)
from uh.references import Reference, format_reference, parse_reference

EXTRA_FILE = "relation_extra.csv"
ONE_WAY_FILE = "relation_one_way.csv"
TAGS_FILE = "tags.csv"
EXTRA_COLUMNS = ["source guid", "source", "target", "description"]
ONE_WAY_COLUMNS = ["source guid", "source", "target guid", "target"]
TAG_COLUMNS = ["name", "description"]
KINDS: tuple[NoteType, ...] = ("person", "event", "qa", "cloze", "period")
PERSONAL_KINDS = ("person", "event", "period")
PERSONAL_TARGETS = ("person", "event")

_OWN_COLUMNS: dict[NoteType, dict[str, str]] = {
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
_IMG = re.compile(r'<img(?: alt="([^"]*)")? src="([^"]*)">')


@dataclass(frozen=True)
class LoadError:
    file: str
    row: int
    column: str
    code: str
    message: str


@dataclass(frozen=True)
class LoadErrors:
    errors: tuple[LoadError, ...]


def header_of(kind: NoteType) -> list[str]:
    cols = ["guid", *_OWN_COLUMNS[kind]]
    for target in TARGET_KINDS:
        cols += [f"related {target} {i}" for i in range(1, 6)]
        if kind in PERSONAL_KINDS and target in PERSONAL_TARGETS:
            cols += [f"personal related {target} {i}" for i in range(1, 4)]
    return [*cols, "notes", "personal notes", "source & license", "tags"]


def _read_rows(
    name: str, data: bytes, expected: list[str], errors: list[LoadError]
) -> list[tuple[int, dict[str, str]]]:
    try:
        text = data.decode("utf-8-sig")
    except UnicodeDecodeError:
        errors.append(LoadError(name, 0, "", "bad_encoding", "file is not UTF-8"))
        return []
    lines = re.findall(r"[^\r\n]*(?:\r\n|\r|\n)|[^\r\n]+", text)
    reader = csv.reader(lines)
    rows: list[tuple[int, list[str]]] = []
    previous_end = 0
    for record in reader:
        if record:
            rows.append((previous_end + 1, record))
        previous_end = reader.line_num
    if not rows:
        errors.append(LoadError(name, 0, "", "missing_column", "file has no header"))
        return []
    header = rows[0][1]
    for col in sorted({c for c in header if header.count(c) > 1}):
        errors.append(
            LoadError(name, 1, col, "duplicate_column", f"duplicate column {col!r}")
        )
    for col in header:
        if col not in expected:
            errors.append(
                LoadError(name, 1, col, "unknown_column", f"unknown column {col!r}")
            )
    for col in expected:
        if col not in header:
            errors.append(
                LoadError(name, 1, col, "missing_column", f"missing column {col!r}")
            )
    if len(set(header)) != len(header) or set(header) != set(expected):
        return []
    out: list[tuple[int, dict[str, str]]] = []
    for number, row in rows[1:]:
        if len(row) != len(header):
            errors.append(
                LoadError(name, number, "", "bad_row", "wrong number of cells")
            )
        else:
            out.append((number, dict(zip(header, row, strict=True))))
    return out


def _unescape_alt(s: str) -> str:
    return (
        s.replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&quot;", '"')
        .replace("&amp;", "&")
    )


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


def decode(files: dict[str, bytes], repair: bool = False) -> Dataset | LoadErrors:
    errors: list[LoadError] = []
    names = {k: f"{k}.csv" for k in KINDS}
    for name in (*names.values(), EXTRA_FILE, ONE_WAY_FILE, TAGS_FILE):
        if name not in files:
            errors.append(LoadError(name, 0, "", "missing_file", f"{name} is missing"))
    if errors:
        return LoadErrors(tuple(errors))

    raw: list[tuple[str, int, dict[str, str], Note]] = []
    seen: set[str] = set()
    for kind in KINDS:
        for number, row in _read_rows(
            names[kind], files[names[kind]], header_of(kind), errors
        ):
            note = _note_of(kind, row, names[kind], number, errors)
            if note.guid in seen:
                errors.append(
                    LoadError(
                        names[kind],
                        number,
                        "guid",
                        "duplicate_guid",
                        f"duplicate guid {note.guid!r}",
                    )
                )
            seen.add(note.guid)
            raw.append((names[kind], number, row, note))

    notes = [n for *_, n in raw]
    by_guid = {n.guid: n for n in notes}
    relations: list[Relation] = []
    keys: set[tuple[str, str]] = set()

    def add(rel: Relation, file: str, number: int, column: str) -> None:
        if (rel.source, rel.target) in keys:
            msg = f"relation to {rel.target!r} appears twice"
            errors.append(LoadError(file, number, column, "duplicate_relation", msg))
        keys.add((rel.source, rel.target))
        relations.append(rel)

    for file, number, row, note in raw:
        for target_kind in TARGET_KINDS:
            for i in range(1, 6):
                column = f"related {target_kind} {i}"
                if not row[column]:
                    continue
                found = _resolve(
                    row[column],
                    (target_kind,),
                    notes,
                    file,
                    number,
                    column,
                    repair,
                )
                if isinstance(found, LoadError):
                    errors.append(found)
                else:
                    target, description = found
                    add(
                        Relation(note.guid, target.guid, description, True),
                        file,
                        number,
                        column,
                    )

    for number, row in _read_rows(EXTRA_FILE, files[EXTRA_FILE], EXTRA_COLUMNS, errors):
        source: Note | None = by_guid.get(row["source guid"])
        if row["source guid"] and source is None:
            msg = f"no note with guid {row['source guid']!r}"
            errors.append(
                LoadError(EXTRA_FILE, number, "source guid", "unknown_source", msg)
            )
            continue
        if source is None:
            found = _resolve(
                row["source"],
                TARGET_KINDS,
                notes,
                EXTRA_FILE,
                number,
                "source",
                repair,
            )
            if isinstance(found, LoadError):
                errors.append(found)
                continue
            source = found[0]
        target_found = _resolve(
            row["target"],
            TARGET_KINDS,
            notes,
            EXTRA_FILE,
            number,
            "target",
            repair,
        )
        if isinstance(target_found, LoadError):
            errors.append(target_found)
            continue
        add(
            Relation(source.guid, target_found[0].guid, row["description"], False),
            EXTRA_FILE,
            number,
            "target",
        )

    rows = _read_rows(ONE_WAY_FILE, files[ONE_WAY_FILE], ONE_WAY_COLUMNS, errors)
    marks = {(r["source guid"], r["target guid"]) for _, r in rows}
    relations = [
        replace(r, one_way=True)
        if (r.source, r.target) in marks and (r.target, r.source) not in keys
        else r
        for r in relations
    ]

    tags = tuple(
        Tag(r["name"], r["description"])
        for _, r in _read_rows(TAGS_FILE, files[TAGS_FILE], TAG_COLUMNS, errors)
    )
    if errors:
        return LoadErrors(tuple(errors))
    return Dataset(tuple(notes), tuple(relations), tags)


def _note_of(
    kind: NoteType, row: dict[str, str], file: str, number: int, errors: list[LoadError]
) -> Note:
    values = {
        attr: row[col] for col, attr in _OWN_COLUMNS[kind].items() if attr != "picture"
    }
    note = Note(
        guid=row["guid"],
        type=kind,
        notes=row["notes"],
        source_license=row["source & license"],
        tags=tuple(t for t in row["tags"].split(", ") if t),
        **values,
    )
    cell = row.get("picture", "")
    if cell:
        m = _IMG.fullmatch(cell)
        if m is None:
            msg = 'picture must be <img src="…"> or <img alt="…" src="…">'
            errors.append(LoadError(file, number, "picture", "bad_picture", msg))
        else:
            note = replace(
                note,
                picture=_unescape_alt(m.group(2)),
                picture_alt=_unescape_alt(m.group(1) or ""),
            )
    return note


def _resolve(
    text: str,
    kinds: tuple[NoteType, ...],
    notes: Sequence[Note],
    file: str,
    number: int,
    column: str,
    repair: bool,
) -> LoadError | tuple[Note, str]:
    ref = (
        _parse_label(text) if column in ("source", "target") else parse_reference(text)
    )
    candidates = [n for n in notes if n.type in kinds]
    matches = [n for n in candidates if n.name == ref.name and ref.name]
    fuzzy = False
    where = (file, number, column)
    if not matches:
        close = difflib.get_close_matches(
            ref.name, [n.name for n in candidates], n=2, cutoff=0.8
        )
        if repair and len(close) == 1:
            fuzzy = True
            matches = [n for n in candidates if n.name == close[0]]
        if not matches:
            hint = ""
            if close:
                suggestion = next(n for n in candidates if n.name == close[0])
                hint = f"; did you mean {_label(suggestion)!r}?"
            return LoadError(
                *where,
                "unknown_reference",
                f"no {'/'.join(kinds)} named {ref.name!r}{hint}",
            )
    if len(matches) > 1:
        return LoadError(
            *where, "ambiguous_reference", f"several notes named {ref.name!r}"
        )
    target = matches[0]
    expected = _parse_label(_label(target))
    dates_differ = (ref.date_start, ref.date_end) != (
        expected.date_start,
        expected.date_end,
    )
    if (fuzzy or not repair) and dates_differ:
        return LoadError(
            *where, "date_mismatch", f"dates differ, expected {_label(target)!r}"
        )
    return target, ref.description or ""


class _Sink:
    def __init__(self) -> None:
        self.parts: list[str] = []

    def write(self, s: str) -> int:
        self.parts.append(s)
        return len(s)


def _write(header: list[str], rows: list[dict[str, str]]) -> bytes:
    sink = _Sink()
    writer = csv.DictWriter(  # noqa: TID251  # the one canonical CSV writer
        sink,
        fieldnames=header,
        lineterminator="\n",
        quoting=csv.QUOTE_ALL,
        escapechar=None,
        doublequote=True,
    )
    writer.writeheader()
    writer.writerows(rows)
    return "".join(sink.parts).encode()


def encode(dataset: Dataset) -> dict[str, bytes]:
    out: dict[str, bytes] = {}
    for kind in KINDS:
        header = header_of(kind)
        rows = [row_of(n, dataset) for n in dataset.notes if n.type == kind]
        rows.sort(key=lambda r: (r[header[1]].lower(), r["guid"]))
        out[f"{kind}.csv"] = _write(header, rows)

    extra: list[tuple[str, str, str, dict[str, str]]] = []
    for rel in dataset.relations:
        if rel.important:
            continue
        source, target = _ends(rel, dataset)
        label = source_label(source)
        extra.append(
            (
                label.lower(),
                _label(target).lower(),
                source.guid,
                {
                    "source guid": source.guid,
                    "source": label,
                    "target": _label(target),
                    "description": rel.description,
                },
            )
        )
    extra.sort(key=lambda e: e[:3])
    out[EXTRA_FILE] = _write(EXTRA_COLUMNS, [e[3] for e in extra])

    marks = [
        {
            "source guid": r.source,
            "source": source_label(source),
            "target guid": r.target,
            "target": _label(target),
        }
        for r in dataset.relations
        if r.one_way
        for source, target in [_ends(r, dataset)]
    ]
    marks.sort(key=lambda m: (m["source"].lower(), m["target"].lower(), *m.values()))
    out[ONE_WAY_FILE] = _write(ONE_WAY_COLUMNS, marks)

    tags = sorted(dataset.tags, key=lambda t: t.name)
    out[TAGS_FILE] = _write(
        TAG_COLUMNS, [{"name": t.name, "description": t.description} for t in tags]
    )
    return out


def fill_guids(
    files: dict[str, bytes], new_guid: Callable[[], str]
) -> dict[str, bytes]:
    """People who add a row by hand leave its GUID empty."""
    out = dict(files)
    for kind in KINDS:
        name, header = f"{kind}.csv", header_of(kind)
        rows = [r for _, r in _read_rows(name, files.get(name, b""), header, [])]
        if not all(r["guid"] for r in rows):
            out[name] = _write(
                header, [{**r, "guid": r["guid"] or new_guid()} for r in rows]
            )
    return out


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
    for col, attr in _OWN_COLUMNS[note.type].items():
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
