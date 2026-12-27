import re
from collections import defaultdict
from collections.abc import Callable, Collection, Sequence
from dataclasses import dataclass, replace

from uh.codec import (
    LoadErrors,
    decode,
    encode,
    readable_description,
    readable_name,
    translatable,
)
from uh.dates import is_before, year_of
from uh.model import (
    LANGUAGES,
    MAX_IMPORTANT,
    TARGET_KINDS,
    Dataset,
    Note,
    NoteType,
    Translation,
    titled,
)

IMAGE_EXTENSIONS = (".jpg", ".jpeg", ".png")
ADULT_AGE = 20
_MEDIA_EXTENSIONS = (*IMAGE_EXTENSIONS, ".gif")
_CLOZE = re.compile(
    r"\{\{c[1-9]\d*::(?!\s*(?:::|\}\}))(?:(?!\{\{|\}\}).)+\}\}", re.DOTALL
)
_TAGS = ["b", "strong", "i", "em", "sub", "sup", "ul", "ol", "li"]
# Anki runs scripts in cards, so all other HTML is refused, not repaired.
_HTML = re.compile(
    rf'<(?:br|/?(?:{"|".join(_TAGS)})|a href="https?://[^\s"<>]+"|/a)>|<(?=[\s\d=]|$)'
)
_NAME_FIELDS: dict[NoteType, str] = {
    "person": "name",
    "event": "name",
    "qa": "question",
    "period": "name",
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


def _bad_html(text: str) -> str | None:
    if "<" not in text:
        return None
    rest = _HTML.sub("", text)
    if "<" not in rest:
        return None
    found = rest[rest.index("<") :][:30]
    allowed = ", ".join(["br", *_TAGS])
    return (
        f'{found!r} is not allowed: only {allowed} and <a href="https://…">, '
        "without other attributes"
    )


def periods_of(note: Note) -> set[str] | None:
    """The period tags that follow from the dates; None if the dates do not tell."""
    if note.type == "period":
        return None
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
    plain = re.sub(r"</?\w+>", "", titled(note).name)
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
    errors += _translation_errors(dataset)
    errors += _relation_errors(dataset)
    errors += _duplicate_errors(dataset)
    errors += _image_name_errors(dataset)
    return errors


def _note_errors(note: Note, vocabulary: set[str]) -> list[Error]:
    out: list[Error] = []

    def add(field: str, code: str, message: str) -> None:
        out.append(Error(note.guid, field, code, message))

    for field in _TEXT_FIELDS:
        value: str = getattr(note, field)
        if value != value.strip():
            add(field, "whitespace", "leading or trailing whitespace")
        if field != "picture_alt" and (html := _bad_html(value)):
            add(field, "bad_html", html)
    name_field = _NAME_FIELDS.get(note.type)
    if name_field and not getattr(titled(note), name_field):
        add(name_field, "missing_name", f"{name_field} is required")
    elif note.name and not readable_name(note):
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
    if note.type == "period":
        if not note.date_start:
            add("date_start", "missing_date", "a period needs a start")
        if not note.source_license:
            add("source_license", "missing_source", "a period needs a source")
    elif not any(t.startswith("UH::Period::") for t in note.tags):
        add("tags", "missing_period_tag", "at least one Period tag is required")
    for tag in note.tags:
        if tag not in vocabulary:
            add("tags", "unknown_tag", f"tag {tag!r} is not in tags.json")
    if len(set(note.tags)) != len(note.tags):
        add("tags", "duplicate_tag", "a tag is listed twice")
    text = titled(note).text
    only_translated = text != "" and not note.text
    if note.type == "cloze" and not only_translated and not _is_cloze(text):
        add("text", "bad_cloze", _BAD_CLOZE)
    return out


_BAD_CLOZE = "cloze needs {{c1::...}} and balanced braces"


def _is_cloze(text: str) -> bool:
    rest = _CLOZE.sub("", text)
    return bool(_CLOZE.search(text)) and "{{" not in rest and "}}" not in rest


def _cloze_numbers(text: str) -> set[str]:
    return {m[0].split("::")[0] for m in _CLOZE.finditer(text)}


def _text_error(note: Note, name: str, text: str) -> tuple[str, str] | None:
    if text != text.strip():
        return "whitespace", "leading or trailing whitespace"
    if name != "picture_alt" and (html := _bad_html(text)):
        return "bad_html", html
    if name == "text" and not _is_cloze(text):
        return "bad_cloze", _BAD_CLOZE
    if name == "text" and _cloze_numbers(text) != _cloze_numbers(titled(note).text):
        return "cloze_differs", "each language must hide the same numbers"
    if name == "name" and not readable_name(replace(note, name=text)):
        return "ambiguous_name", "remove ':', '–' or '(' from the name"
    return None


def _translation_errors(dataset: Dataset) -> list[Error]:
    out: list[Error] = []
    guids = {n.guid for n in dataset.notes}
    for language in LANGUAGES:
        names: set[tuple[str, str]] = set()
        for note in dataset.notes:
            found = note.translations.get(language, Translation())
            start = f"translations.{language}"
            if not found.guid:
                msg = f"no GUID for {language}: run validate --auto-fix"
                out.append(Error(note.guid, f"{start}.guid", "missing_guid", msg))
            elif found.guid in guids:
                msg = f"the GUID {found.guid!r} is used twice"
                out.append(Error(note.guid, f"{start}.guid", "duplicate_guid", msg))
            guids.add(found.guid)
            for field in translatable(note.type):
                text = found.texts.get(field, "")
                if text and (problem := _text_error(note, field, text)):
                    out.append(Error(note.guid, f"{start}.{field}", *problem))
            if name := found.texts.get("name"):
                if (note.type, name) in names:
                    msg = f"{name!r} is used twice"
                    out.append(
                        Error(note.guid, f"{start}.name", "duplicate_value", msg)
                    )
                names.add((note.type, name))
    return out


def _relation_errors(dataset: Dataset) -> list[Error]:
    out: list[Error] = []
    important: dict[tuple[str, str], int] = defaultdict(int)
    notes = {n.guid: titled(n) for n in dataset.notes}
    readable = {guid for guid, n in notes.items() if readable_name(n)}
    for rel in dataset.relations:
        source, target = notes.get(rel.source), notes.get(rel.target)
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
        if target.type not in TARGET_KINDS:
            msg = f"{rel.target!r} is a {target.type}, which cannot be a target"
            out.append(Error(rel.source, "relations", "bad_target_type", msg))
        elif rel.important:
            important[(rel.source, target.type)] += 1
        for text in (rel.description, *rel.translations.values()):
            if html := _bad_html(text):
                msg = f"description for {target.name}: {html}"
                out.append(Error(rel.source, "relations", "bad_html", msg))
            if text != text.strip():
                msg = f"description for {target.name}: whitespace at the ends"
                out.append(Error(rel.source, "relations", "whitespace", msg))
            elif (
                rel.important
                and ")" in text  # else the name ends at its own ":"; saves time
                and target.guid in readable
                and not readable_description(target, text)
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
    checked = {
        "person": ("name", "known_for"),
        "event": ("name", "summary"),
        "period": ("name", "summary"),
    }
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
    return [Error("", e.file, e.code, e.message) for e in errors.errors]


def check_files(files: dict[str, bytes], media_files: Collection[str]) -> list[Error]:
    dataset = decode(files)
    if isinstance(dataset, LoadErrors):
        return load_errors(dataset)
    errors = validate(dataset, media_files)
    for name, content in encode(dataset).items():
        if files[name] != content:
            errors.append(
                Error("", name, "not_canonical", "file differs from canonical form")
            )
    return errors


def with_guids(note: Note, new_guid: Callable[[], str]) -> Note:
    """Each note has a GUID for the deck of each language from the start."""
    found = {k: note.translations.get(k, Translation()) for k in LANGUAGES}
    made = {k: t if t.guid else replace(t, guid=new_guid()) for k, t in found.items()}
    return replace(note, translations=made)


def autofix(
    files: dict[str, bytes], media_files: Sequence[str], new_guid: Callable[[], str]
) -> FixResult | list[Error]:
    dataset = decode(files)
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
        notes.append(with_guids(note, new_guid))
    return FixResult(encode(replace(dataset, notes=tuple(notes))), tuple(renames))
