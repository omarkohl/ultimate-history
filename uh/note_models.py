from pathlib import Path

from ruamel.yaml import YAML

from uh.cards import NoteModel, split_template
from uh.model import NoteType


def read_note_model(repo_dir: Path, kind: NoteType) -> NoteModel:
    folder = repo_dir / "src" / "note_models" / kind
    config = YAML(typ="safe").load(folder / f"{kind}.yaml")
    return NoteModel(
        templates=tuple(
            split_template(
                t["name"], (repo_dir / t["html_file"]).read_text(encoding="utf-8")
            )
            for t in config["templates"]
        ),
        css=(repo_dir / config["css_file"]).read_text(encoding="utf-8"),
        is_cloze=bool(config.get("is_cloze")),
    )
