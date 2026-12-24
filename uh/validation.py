import re
from collections import defaultdict
from collections.abc import Collection, Sequence
from dataclasses import dataclass, replace

from uh.codec import (
    PERIODS_FILE,
    LoadErrors,
    decode,
    encode,
    readable_description,
    readable_name,
)
from uh.dates import is_before, year_of
from uh.model import MAX_IMPORTANT, Dataset, Note, NoteType

IMAGE_EXTENSIONS = (".jpg", ".jpeg", ".png")
ADULT_AGE = 20
_MEDIA_EXTENSIONS = (*IMAGE_EXTENSIONS, ".gif")
_CLOZE = re.compile(
    r"\{\{c[1-9]\d*::(?!\s*(?:::|\}\}))(?:(?!\{\{|\}\}).)+\}\}", re.DOTALL
)
_NAME_FIELDS: dict[NoteType, str] = {
    "person": "name",
    "event": "name",
    "qa": "question",
}
_TEXT_FIELDS = (
    "name",
    "known_for",
    "summary",
    "date_start",
    "date_end",
    "picture",
    "picture_alt",
    "question",
    "answer",
    "text",
    "notes",
    "source_license",
)


@dataclass(frozen=True)
class Error:
    guid: str
    field: str
    code: str
    message: str


@dataclass(frozen=True)
class FixResult:
    files: dict[str, bytes]
    renames: tuple[tuple[str, str], ...]


def normalize_name(name: str) -> str:
    name = re.sub(r"[^\w\s-]", "", name)
    name = name.lower().strip().replace(" ", "-")
    return re.sub(r"-+", "-", name)


def _period(year: int) -> str:
    if year < -4000:
        return "UH::Period::Prehistory"
    if year < -3000:
        return "UH::Period::4th_Millennium_BCE"
    century = (abs(year) - 1) // 100 + 1
    teen = 10 < century % 100 < 14
    suffix = "th" if teen else {1: "st", 2: "nd", 3: "rd"}.get(century % 10, "th")
    era = "_BCE" if year < 0 else ""
    return f"UH::Period::{century}{suffix}_Century{era}"


def periods_of(note: Note) -> set[str] | None:
    """The period tags that follow from the dates; None if the dates do not tell."""
    try:
        start, end = year_of(note.date_start), year_of(note.date_end)
    except ValueError:
        return None
    if start is None:
        return None
    if note.type == "person" and start >= -4000:
        if end is None:
            return None
        adult = start + ADULT_AGE
        start = min(adult + 1 if start < 0 <= adult else adult, end)
    years = range(max(start, -4001), max(start, end or start, -4001) + 1)
    return {_period(y) for y in years if y != 0}


@dataclass(frozen=True)
class PeriodMismatch:
    guid: str
    missing: tuple[str, ...]
    extra: tuple[str, ...]


def period_mismatches(dataset: Dataset) -> list[PeriodMismatch]:
    out: list[PeriodMismatch] = []
    for note in dataset.notes:
        want = periods_of(note)
        have = {t for t in note.tags if t.startswith("UH::Period::")}
        if want is not None and want != have:
            missing, extra = sorted(want - have), sorted(have - want)
            out.append(PeriodMismatch(note.guid, tuple(missing), tuple(extra)))
    return out


def image_name(note: Note, extension: str) -> str:
    plain = re.sub(r"</?\w+>", "", note.name)
    return f"uh_{normalize_name(plain)}{extension}"


def extension_of(filename: str) -> str:
    dot = filename.rfind(".")
    return filename[dot:] if dot > 0 else ""


def validate(dataset: Dataset, media_files: Collection[str]) -> list[Error]:
    return validate_data(dataset) + _media_errors(dataset, media_files)


def validate_data(dataset: Dataset) -> list[Error]:
    errors: list[Error] = []
    vocabulary = {t.name for t in dataset.tags}
    for note in dataset.notes:
        errors += _note_errors(note, vocabulary)
    errors += _relation_errors(dataset)
    errors += _duplicate_errors(dataset)
    errors += _image_name_errors(dataset)
    errors += _period_errors(dataset)
    return errors


def _note_errors(note: Note, vocabulary: set[str]) -> list[Error]:
    out: list[Error] = []

    def add(field: str, code: str, message: str) -> None:
        out.append(Error(note.guid, field, code, message))

    for field in _TEXT_FIELDS:
        value: str = getattr(note, field)
        if value != value.strip():
            add(field, "whitespace", "leading or trailing whitespace")
    name_field = _NAME_FIELDS.get(note.type)
    if name_field and not getattr(note, name_field):
        add(name_field, "missing_name", f"{name_field} is required")
    elif name_field == "name" and not readable_name(note):
        msg = "relations cannot hold this name: add a date or remove ':', '–' or '('"
        add("name", "ambiguous_name", msg)
    known: list[bool] = []
    for field in ("date_start", "date_end"):
        try:
            known.append(year_of(getattr(note, field)) is not None)
        except ValueError as e:
            known.append(False)
            add(field, "invalid_date", str(e))
    if all(known) and is_before(note.date_end, note.date_start):
        add("date_end", "end_before_start", "the end is before the start")
    if not any(t.startswith("UH::Region::") for t in note.tags):
        add("tags", "missing_region_tag", "at least one Region tag is required")
    if not any(t.startswith("UH::Period::") for t in note.tags):
        add("tags", "missing_period_tag", "at least one Period tag is required")
    for tag in note.tags:
        if tag not in vocabulary:
            add("tags", "unknown_tag", f"tag {tag!r} is not in tags.csv")
    if len(set(note.tags)) != len(note.tags):
        add("tags", "duplicate_tag", "a tag is listed twice")
    if note.type == "cloze":
        rest = _CLOZE.sub("", note.text)
        if not _CLOZE.search(note.text) or "{{" in rest or "}}" in rest:
            add("text", "bad_cloze", "cloze needs {{c1::...}} and balanced braces")
    return out


def _relation_errors(dataset: Dataset) -> list[Error]:
    out: list[Error] = []
    important: dict[tuple[str, str], int] = defaultdict(int)
    for rel in dataset.relations:
        source, target = dataset.note(rel.source), dataset.note(rel.target)
        if source is None or target is None:
            missing = rel.source if source is None else rel.target
            out.append(
                Error(rel.source, "relations", "unknown_note", f"no note {missing!r}")
            )
            continue
        if rel.source == rel.target:
            out.append(
                Error(
                    rel.source, "relations", "self_relation", "note relates to itself"
                )
            )
        if target.type not in ("person", "event"):
            msg = f"{rel.target!r} is a {target.type}; only person/event can be targets"
            out.append(Error(rel.source, "relations", "bad_target_type", msg))
        elif rel.important:
            important[(rel.source, target.type)] += 1
        if rel.description != rel.description.strip():
            msg = f"description for {target.name}: whitespace at the ends"
            out.append(Error(rel.source, "relations", "whitespace", msg))
        elif (
            rel.important
            and readable_name(target)
            and not readable_description(target, rel.description)
        ):
            msg = (
                f"description for {target.name} contains a date in "
                "parentheses before ':' or '–'; rephrase it"
            )
            out.append(Error(rel.source, "relations", "ambiguous_description", msg))
    for (guid, kind), count in sorted(important.items()):
        if count > MAX_IMPORTANT:
            msg = f"{count} important {kind} relations, at most {MAX_IMPORTANT}"
            out.append(Error(guid, "relations", "too_many_important", msg))
    return out


def _duplicate_errors(dataset: Dataset) -> list[Error]:
    out: list[Error] = []
    checked = {"person": ("name", "known_for"), "event": ("name", "summary")}
    for kind, fields in checked.items():
        for field in fields:
            seen: dict[str, list[str]] = defaultdict(list)
            for note in dataset.notes:
                value = getattr(note, field).strip()
                if note.type == kind and value:
                    seen[value].append(note.guid)
            for value, guids in seen.items():
                if len(guids) > 1:
                    out += [
                        Error(g, field, "duplicate_value", f"{value!r} is used twice")
                        for g in guids
                    ]
    return out


def _period_errors(dataset: Dataset) -> list[Error]:
    out: list[Error] = []
    regions = {t.name for t in dataset.tags if t.name.startswith("UH::Region::")}
    names: set[str] = set()
    for period in dataset.periods:

        def add(code: str, message: str, name: str = period.name) -> None:
            out.append(Error("", PERIODS_FILE, code, f"{name!r}: {message}"))

        if not period.name:
            add("missing_name", "a period needs a name")
        if period.name in names:
            add("duplicate_value", "the name is used twice")
        names.add(period.name)
        try:
            start, end = year_of(period.start), year_of(period.end)
        except ValueError as e:
            add("invalid_date", str(e))
        else:
            if start is None:
                add("missing_date", "a period needs a start")
            elif end is not None and is_before(period.end, period.start):
                add("end_before_start", "the end is before the start")
        if period.region not in regions:
            add("unknown_tag", f"region {period.region!r} is not in tags.csv")
        if not period.source:
            add("missing_source", "a period needs a source for its dates")
    return out


def _is_valid_image_name(note: Note) -> bool:
    ext = extension_of(note.picture)
    return ext in IMAGE_EXTENSIONS and note.picture == image_name(note, ext)


def _image_name_errors(dataset: Dataset) -> list[Error]:
    out: list[Error] = []
    users: dict[str, list[str]] = defaultdict(list)
    for note in dataset.notes:
        if note.picture:
            users[note.picture].append(note.guid)
    for name, guids in sorted(users.items()):
        if len(guids) > 1:
            msg = f"{name!r} is used by {len(guids)} notes"
            out += [Error(g, "picture", "duplicate_picture", msg) for g in guids]
    for note in dataset.notes:
        if note.picture and not _is_valid_image_name(note):
            expected = image_name(note, "<.jpg|.jpeg|.png>")
            msg = f"{note.picture!r} should be {expected!r}"
            out.append(Error(note.guid, "picture", "image_name", msg))
    return out


def _media_errors(dataset: Dataset, media_files: Collection[str]) -> list[Error]:
    out: list[Error] = []
    referenced = {n.picture for n in dataset.notes if n.picture}
    for note in dataset.notes:
        if note.picture and note.picture not in media_files:
            msg = f"{note.picture!r} is not in src/media"
            out.append(Error(note.guid, "picture", "image_missing", msg))
    for name in sorted(media_files):
        if extension_of(name).lower() in _MEDIA_EXTENSIONS and name not in referenced:
            msg = f"{name!r} is in src/media but no note uses it"
            out.append(Error("", name, "image_unreferenced", msg))
    return out


def load_errors(errors: LoadErrors) -> list[Error]:
    return [
        Error("", e.file, e.code, f"row {e.row}, column {e.column!r}: {e.message}")
        for e in errors.errors
    ]


def check_files(files: dict[str, bytes], media_files: Collection[str]) -> list[Error]:
    dataset = decode(files)
    if isinstance(dataset, LoadErrors):
        return load_errors(dataset)
    errors = validate(dataset, media_files)
    for name, content in encode(dataset).items():
        if files[name].removeprefix(b"\xef\xbb\xbf") != content or files[
            name
        ].startswith(b"\xef\xbb\xbf"):
            errors.append(
                Error("", name, "not_canonical", "file differs from canonical form")
            )
    return errors


def autofix(
    files: dict[str, bytes], media_files: Sequence[str]
) -> FixResult | list[Error]:
    dataset = decode(files, repair=True)
    if isinstance(dataset, LoadErrors):
        return load_errors(dataset)
    taken = set(media_files)
    moved: set[str] = set()
    renames: list[tuple[str, str]] = []
    notes: list[Note] = []
    for note in dataset.notes:
        ext = extension_of(note.picture).lower()
        new = image_name(note, ext)
        if (
            note.picture
            and ext in IMAGE_EXTENSIONS
            and note.picture != new
            and note.picture in taken
            and note.picture not in moved
            and new not in taken
        ):
            renames.append((note.picture, new))
            moved.add(note.picture)
            taken.add(new)
            note = replace(note, picture=new)
        notes.append(note)
    return FixResult(encode(replace(dataset, notes=tuple(notes))), tuple(renames))
