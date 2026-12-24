"""Writes the deck as CrowdAnki reads it: one deck.json and a folder with the media."""

import json
import os
import shutil
from pathlib import Path
from typing import Any

from ruamel.yaml import YAML

from uh.cards import anki_fields
from uh.codec import KINDS
from uh.model import NoteType
from uh.note_models import read_config, read_css, read_template
from uh.store import Store

DECK_FOLDER = Path("build", "Ultimate_History")


def write_deck(store: Store) -> None:
    folder = store.repo_dir / DECK_FOLDER
    text = json.dumps(deck_of(store), indent=4, ensure_ascii=False)
    shutil.rmtree(folder / "media", ignore_errors=True)
    shutil.copytree(store.media_dir, folder / "media")
    temp = folder / ".deck.json.tmp"
    temp.write_text(text, encoding="utf-8")
    os.replace(temp, folder / "deck.json")


def deck_of(store: Store) -> dict[str, Any]:
    headers = store.repo_dir / "src" / "headers"
    header = YAML(typ="safe").load(headers / "header1.yaml")
    header["desc"] = (headers / "description.html").read_text(encoding="utf-8")
    name = header.pop("name")
    note_types = {kind: _note_type(store.repo_dir, kind) for kind in KINDS}
    return {
        "__type__": "Deck",
        "children": [],
        **header,
        "media_files": store.media_files(),
        "name": name,
        "note_models": list(note_types.values()),
        "notes": [n for k, t in note_types.items() for n in _notes(store, k, t)],
    }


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
    store: Store, kind: NoteType, note_type: dict[str, Any]
) -> list[dict[str, Any]]:
    ds = store.dataset
    columns = [f["name"].lower() for f in note_type["flds"]]
    rows = [anki_fields(n, ds) for n in ds.notes if n.type == kind]
    rows.sort(key=lambda r: (r[columns[0]].lower(), r["guid"]))
    return [
        {
            "__type__": "Note",
            "data": "",
            "fields": [row[c] for c in columns],
            "flags": 0,
            "guid": row["guid"],
            "note_model_uuid": note_type["crowdanki_uuid"],
            "tags": [t for t in row["tags"].split(", ") if t],
        }
        for row in rows
    ]
