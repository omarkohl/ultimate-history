"""Reads what a deck in another language calls its tags, fields and cards."""

import re
from dataclasses import dataclass, replace
from functools import lru_cache
from pathlib import Path
from typing import Any

from ruamel.yaml import YAML

from uh.cards import NoteModel, Template
from uh.model import Language, NoteType

_PART = re.compile(r"(<[^>]*>|\{\{[^}]*\}\})")
_FIELD = re.compile(r"\{\{([#^/]?(?:cloze:)?)([^}]*)\}\}")
_APP = "https://app.ultimatehistory.org/?lang="


@dataclass(frozen=True)
class NoteTypeName:
    id: str
    name: str


@dataclass(frozen=True)
class Wording:
    language: Language
    name: str
    deck: dict[str, Any]
    note_types: dict[NoteType, NoteTypeName]
    fields: dict[str, str]
    cards: dict[str, str]
    texts: dict[str, str]
    tags: dict[str, str]
    tag_descriptions: dict[str, str]

    def template(self, html: str) -> str:
        """The text of a card in this language, with the English field names."""
        parts = _PART.split(html.replace(f"{_APP}en#", f"{_APP}{self.language}#"))
        return "".join(p if i % 2 else self._text(p) for i, p in enumerate(parts))

    def with_fields(self, html: str) -> str:
        def rename(m: re.Match[str]) -> str:
            name = m[2] if m[2] == "Tags" else _get(self.fields, m[2], "field")
            return f"{{{{{m[1]}{name}}}}}"

        return _FIELD.sub(rename, html)

    def note_model(self, model: NoteModel) -> NoteModel:
        """The model with the texts of this language, for the English field names."""
        templates = tuple(
            Template(
                self.card(t.name), self.template(t.question), self.template(t.answer)
            )
            for t in model.templates
        )
        return replace(model, templates=templates)

    def field(self, name: str) -> str:
        return _get(self.fields, name, "field")

    def card(self, name: str) -> str:
        return _get(self.cards, name, "card")

    def tag(self, name: str) -> str:
        return _get(self.tags, name, "tag")

    def _text(self, part: str) -> str:
        text = part.strip()
        if not re.search(r"[^\W\d_]", text):
            return part
        return part.replace(text, _get(self.texts, text, "text"))


def _get(known: dict[str, str], name: str, what: str) -> str:
    if name not in known:
        raise ValueError(f"src/languages: no translation of the {what} {name!r}")
    return known[name]


def read_wording(repo_dir: Path, language: Language) -> Wording:
    file = repo_dir / "src" / "languages" / f"{language}.yaml"
    return _read(file, file.stat().st_mtime_ns, language)


def tag_names(repo_dir: Path, language: Language) -> dict[str, str]:
    """Empty when the repository has no names in this language."""
    try:
        return read_wording(repo_dir, language).tags
    except FileNotFoundError:
        return {}


@lru_cache(maxsize=8)
def _read(file: Path, _changed: int, language: Language) -> Wording:
    value = YAML(typ="safe").load(file)
    types = {k: NoteTypeName(**v) for k, v in value.pop("note_types").items()}
    return Wording(language=language, note_types=types, **value)
