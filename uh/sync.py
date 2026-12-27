from dataclasses import dataclass

from ruamel.yaml.error import YAMLError

from uh.crowdanki import write_decks
from uh.store import Store
from uh.validation import Error, check_files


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
                write_decks(store)
            except (OSError, KeyError, ValueError, YAMLError) as e:
                raise SyncError(f"export failed: {e!r}") from e
        return _check(store)


def _check(store: Store) -> SyncResult:
    if store.file_errors:
        return SyncResult(store.file_errors)
    return SyncResult(tuple(check_files(store.read_files(), store.media_files())))
