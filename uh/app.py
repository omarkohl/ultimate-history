from pathlib import Path

from brain_brew.utils import generate_anki_guid

from uh.store import Store


def create_store(repo_dir: Path) -> Store:
    return Store(repo_dir, generate_anki_guid)
