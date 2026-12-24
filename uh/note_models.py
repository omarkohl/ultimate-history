from pathlib import Path
from typing import Any

from ruamel.yaml import YAML

from uh.cards import NoteModel, Template, split_template
from uh.model import NoteType


def read_config(repo_dir: Path, kind: NoteType) -> dict[str, Any]:
    folder = repo_dir / "src" / "note_models" / kind
    config: dict[str, Any] = YAML(typ="safe").load(folder / f"{kind}.yaml")
    return config


def read_css(repo_dir: Path, file: str) -> str:
    return (repo_dir / file).read_text(encoding="utf-8")


def read_template(repo_dir: Path, name: str, file: str) -> Template:
    return split_template(name, (repo_dir / file).read_text(encoding="utf-8"))


def read_note_model(repo_dir: Path, kind: NoteType) -> NoteModel:
    config = read_config(repo_dir, kind)
    return NoteModel(
        templates=tuple(
            read_template(repo_dir, t["name"], t["html_file"])
            for t in config["templates"]
        ),
        css=read_css(repo_dir, config["css_file"]),
        is_cloze=bool(config.get("is_cloze")),
    )
