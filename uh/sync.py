import subprocess
import sys
from dataclasses import dataclass
from pathlib import Path

from ruamel.yaml.error import YAMLError

from uh.crowdanki import write_deck
from uh.store import Store
from uh.validation import Error, check_files

TAIL_CHARS = 2000
TIMEOUT_SECONDS = 600


class SyncError(Exception):
    pass


@dataclass(frozen=True)
class SyncResult:
    errors: tuple[Error, ...]


def sync(store: Store) -> SyncResult:
    with store.locked():
        store.canonicalize()
        if not store.file_errors:
            try:
                write_deck(store)
            except (OSError, KeyError, ValueError, YAMLError) as e:
                raise SyncError(f"export failed: {e!r}") from e
        return _check(store)


def import_anki(store: Store) -> SyncResult:
    with store.locked():
        _brainbrew(store.repo_dir, "anki_to_source")
        store.canonicalize()
        return _check(store)


def _check(store: Store) -> SyncResult:
    if store.file_errors:
        return SyncResult(store.file_errors)
    return SyncResult(tuple(check_files(store.read_files(), store.media_files())))


def _brainbrew(repo_dir: Path, recipe: str) -> None:
    exe = Path(sys.executable).parent / "brainbrew"
    try:
        run = subprocess.run(
            [str(exe), "run", f"recipes/{recipe}.yaml"],
            cwd=repo_dir,
            capture_output=True,
            text=True,
            check=False,
            timeout=TIMEOUT_SECONDS,
        )
    except subprocess.TimeoutExpired as e:
        raise SyncError(f"brain-brew {recipe} timed out") from e
    except OSError as e:
        raise SyncError(f"brain-brew {recipe} could not start: {e}") from e
    if run.returncode != 0:
        tail = (run.stdout + run.stderr)[-TAIL_CHARS:]
        raise SyncError(f"brain-brew {recipe} failed:\n{tail}")
