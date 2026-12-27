"""Writes the deck as CrowdAnki reads it: one deck.json and a folder with the media."""

import json
import os
import re
import shutil
import zipfile
from pathlib import Path
from typing import Any

from ruamel.yaml import YAML

from uh.cards import anki_fields
from uh.codec import KINDS
from uh.languages import Wording, read_wording
from uh.localize import localize
from uh.model import LANGUAGES, Dataset, Language, NoteType
from uh.note_models import read_config, read_css, read_template
from uh.store import Store

DECK_FOLDER = Path("build", "Ultimate_History")


def deck_folder(language: Language | None) -> Path:
    end = f"_{language.upper()}" if language else ""
    return DECK_FOLDER.with_name(DECK_FOLDER.name + end)


def write_decks(store: Store) -> None:
    decks = {k: deck_of(store, k) for k in (None, *LANGUAGES)}
    for language, deck in decks.items():
        _write(store, store.repo_dir / deck_folder(language), deck)


def release_file(language: Language | None) -> str:
    return f"{deck_folder(language).name}_CrowdAnki.zip"


def zip_decks(repo_dir: Path) -> list[Path]:
    """One file per language, with the folder that CrowdAnki imports."""
    made = []
    for language in (None, *LANGUAGES):
        folder = repo_dir / deck_folder(language)
        path = folder.with_name(release_file(language))
        with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as file:
            for part in (folder / "deck.json", *sorted(folder.glob("media/*"))):
                file.write(part, part.relative_to(folder.parent))
        made.append(path)
    return made


def _write(store: Store, folder: Path, deck: dict[str, Any]) -> None:
    text = json.dumps(deck, indent=4, ensure_ascii=False)
    shutil.rmtree(folder / "media", ignore_errors=True)
    shutil.copytree(store.media_dir, folder / "media")
    temp = folder / ".deck.json.tmp"
    temp.write_text(text, encoding="utf-8")
    os.replace(temp, folder / "deck.json")


def deck_of(store: Store, language: Language | None = None) -> dict[str, Any]:
    headers = store.repo_dir / "src" / "headers"
    header = YAML(typ="safe").load(headers / "header1.yaml")
    header["desc"] = (headers / "description.html").read_text(encoding="utf-8")
    note_types = {kind: _note_type(store.repo_dir, kind) for kind in KINDS}
    columns = {k: [f["name"].lower() for f in t["flds"]] for k, t in note_types.items()}
    dataset = localize(store.dataset, language)
    if language:
        wording = read_wording(store.repo_dir, language)
        _translate_header(header, wording)
        for kind, note_type in note_types.items():
            _translate_type(note_type, kind, wording)
    name = header.pop("name")
    return {
        "__type__": "Deck",
        "children": [],
        **header,
        "media_files": store.media_files(),
        "name": name,
        "note_models": list(note_types.values()),
        "notes": [
            _translate_note(n, dataset, wording) if language else n
            for k, t in note_types.items()
            for n in _notes(dataset, k, columns[k], t["crowdanki_uuid"], language)
        ],
    }


def _translate_header(header: dict[str, Any], wording: Wording) -> None:
    """The options start as those of the English deck, but are its own."""
    deck, old = wording.deck, header["deck_config_uuid"]
    version = re.search(r"<b>Version: </b>\S+", header["desc"])
    lines = [*deck["description"], version[0] if version else ""]
    header["desc"] = "\n".join(lines) + "\n"
    header["name"] = deck["name"]
    header["crowdanki_uuid"] = deck["crowdanki_uuid"]
    header["deck_config_uuid"] = deck["deck_config_uuid"]
    for config in header["deck_configurations"]:
        if config["crowdanki_uuid"] == old:
            config["crowdanki_uuid"] = deck["deck_config_uuid"]
            config["name"] = deck["name"]


def _translate_type(
    note_type: dict[str, Any], kind: NoteType, wording: Wording
) -> None:
    ours = wording.note_types[kind]
    note_type["crowdanki_uuid"], note_type["name"] = ours.id, ours.name
    for field in note_type["flds"]:
        field["name"] = wording.field(field["name"])
    for card in note_type["tmpls"]:
        card["name"] = wording.card(card["name"])
        for side in ("qfmt", "afmt", "bqfmt", "bafmt"):
            card[side] = wording.with_fields(wording.template(card[side]))


def _translate_note(
    note: dict[str, Any], dataset: Dataset, wording: Wording
) -> dict[str, Any]:
    source = dataset.note(note["guid"])
    assert source is not None
    found = source.translations.get(wording.language)
    if found is None or not found.guid:
        raise ValueError(f"{note['guid']!r} has no GUID: run validate --auto-fix")
    return {**note, "guid": found.guid, "tags": sorted(map(wording.tag, note["tags"]))}


def _note_type(repo_dir: Path, kind: NoteType) -> dict[str, Any]:
    config = read_config(repo_dir, kind)
    return {
        "__type__": "NoteModel",
        "crowdanki_uuid": config["id"],
        "css": read_css(repo_dir, config["css_file"]),
        "flds": [_field(i, f) for i, f in enumerate(config["fields"])],
        "latexPost": "\\end{document}",
        "latexPre": config["latex_pre"],
        "latexsvg": False,
        "name": config["name"],
        "req": config["required_fields_per_template"],
        "sortf": 0,
        "tags": config.get("tags", []),
        "tmpls": [_card(repo_dir, i, t) for i, t in enumerate(config["templates"])],
        "type": 1 if config.get("is_cloze") else 0,
        "vers": [],
    }


def _field(position: int, field: dict[str, Any]) -> dict[str, Any]:
    return {
        "font": field.get("font", "Liberation Sans"),
        "media": [],
        "name": field["name"],
        "ord": position,
        "rtl": False,
        "size": field.get("font_size", 20),
        "sticky": field.get("is_sticky", False),
    }


def _card(repo_dir: Path, position: int, card: dict[str, Any]) -> dict[str, Any]:
    normal = read_template(repo_dir, card["name"], card["html_file"])
    browser = read_template(repo_dir, card["name"], card["browser_html_file"])
    return {
        "afmt": normal.answer,
        "bafmt": browser.answer,
        "bfont": "",
        "bqfmt": browser.question,
        "bsize": 0,
        "did": None,
        "name": card["name"],
        "ord": position,
        "qfmt": normal.question,
        "scratchPad": 0,
    }


def _notes(
    ds: Dataset,
    kind: NoteType,
    columns: list[str],
    type_id: str,
    language: Language | None,
) -> list[dict[str, Any]]:
    rows = [anki_fields(n, ds, language) for n in ds.notes if n.type == kind]
    rows.sort(key=lambda r: (r[columns[0]].lower(), r["guid"]))
    return [
        {
            "__type__": "Note",
            "data": "",
            "fields": [row[c] for c in columns],
            "flags": 0,
            "guid": row["guid"],
            "note_model_uuid": type_id,
            "tags": [t for t in row["tags"].split(", ") if t],
        }
        for row in rows
    ]
