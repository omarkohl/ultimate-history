"""Makes the cards of a note from its Anki templates, by the rules of Anki."""

import re
from collections.abc import Mapping, Sequence
from dataclasses import dataclass

from uh.codec import row_of
from uh.model import Dataset, Language, Note, note_id

_TOKEN = re.compile(r"\{\{([#^/]?)(.*?)\}\}", re.DOTALL)
_CLOZE = re.compile(r"\{\{c(\d+)::(.*?)(?:::(.*?))?\}\}", re.DOTALL)
_BLANK = re.compile(r"(?:\s|</?(?:br|div)\s*/?>)*", re.IGNORECASE)


class TemplateError(ValueError):
    pass


@dataclass(frozen=True)
class Template:
    name: str
    question: str
    answer: str


@dataclass(frozen=True)
class NoteModel:
    templates: tuple[Template, ...]
    css: str
    is_cloze: bool


@dataclass(frozen=True)
class Card:
    name: str
    question: str
    answer: str


@dataclass(frozen=True)
class _Side:
    html: str
    shows_field: bool


def anki_fields(
    note: Note, dataset: Dataset, language: Language | None = None
) -> dict[str, str]:
    """The fields in Anki, with the `id`: a card template cannot read the GUID."""
    return {**row_of(note, dataset, language), "id": note_id(note.guid)}


def cards_of(
    note: Note, dataset: Dataset, model: NoteModel, language: Language | None = None
) -> list[Card]:
    row = anki_fields(note, dataset, language)
    fields = {k: "" if _BLANK.fullmatch(v) else v for k, v in row.items()}
    fields["tags"] = " ".join(sorted(note.tags))
    if model.is_cloze:
        numbers = sorted({int(m[1]) for m in _CLOZE.finditer(note.text)})
        return [
            Card(
                f"{t.name} {n}",
                _render(t.question, fields, n, answer=False).html,
                _render(t.answer, fields, n, answer=True).html,
            )
            for t in model.templates
            for n in numbers
        ]
    cards: list[Card] = []
    for t in model.templates:
        question = _render(t.question, fields, None, answer=False)
        if question.shows_field:
            answer = _render(t.answer, fields, None, answer=True)
            cards.append(Card(t.name, question.html, answer.html))
    return cards


def _render(
    template: str, fields: Mapping[str, str], number: int | None, *, answer: bool
) -> _Side:
    out: list[str] = []
    open_parts: list[tuple[str, bool]] = []
    shows_field = False
    end = 0

    def visible() -> bool:
        return all(shown for _, shown in open_parts)

    def value(key: str) -> str:
        if key.lower() not in fields:
            raise TemplateError(f"no field {key!r}")
        return fields[key.lower()]

    for m in _TOKEN.finditer(template):
        if visible():
            out.append(template[end : m.start()])
        end = m.end()
        mark, key = m[1], m[2].strip()
        if mark == "/":
            if not open_parts or open_parts.pop()[0] != key:
                raise TemplateError(f"{m[0]} closes a part that is not open")
        elif mark:
            open_parts.append((key, bool(value(key)) == (mark == "#")))
        else:
            cloze = number is not None and key.startswith("cloze:")
            text = value(key.removeprefix("cloze:") if cloze else key)
            if visible():
                if number is not None and cloze:
                    text = _hide(text, number, answer=answer)
                out.append(text)
                shows_field |= text != "" and key.lower() != "tags"
    if open_parts:
        raise TemplateError(f"{{{{#{open_parts[-1][0]}}}}} is not closed")
    out.append(template[end:])
    return _Side("".join(out), shows_field)


def _hide(text: str, number: int, *, answer: bool) -> str:
    def part(m: re.Match[str]) -> str:
        if int(m[1]) != number:
            return f'<span class="cloze-inactive">{m[2]}</span>'
        shown = m[2] if answer else f"[{m[3] or '...'}]"
        return f'<span class="cloze">{shown}</span>'

    return _CLOZE.sub(part, text)


def split_template(name: str, text: str) -> Template:
    sides: Sequence[str] = text.replace("\r\n", "\n").split("\n\n--\n\n")
    if len(sides) != 2:
        raise TemplateError(f"{name!r} needs one line with -- between its two sides")
    return Template(name, sides[0], sides[1])
