import os
import shutil
import threading
import uuid
from collections.abc import Callable, Iterator
from contextlib import contextmanager, suppress
from functools import partial
from pathlib import Path

from uh.changeset import (
    ChangeError,
    Changeset,
    Errors,
    MediaAction,
    Result,
    SetPicture,
    apply,
)
from uh.codec import (
    NOTES_FOLDER,
    TAGS_FILE,
    TRANSLATIONS_FOLDER,
    LoadErrors,
    decode,
    encode,
    encode_change,
)
from uh.index import Index
from uh.model import Dataset
from uh.validation import IMAGE_EXTENSIONS, Error, extension_of, load_errors

MAX_UPLOAD_BYTES = 10 * 1024 * 1024


def read_data_files(data_dir: Path) -> dict[str, bytes]:
    return {name: (data_dir / name).read_bytes() for name in _signature(data_dir)}


def write_data_file(data_dir: Path, name: str, content: bytes) -> None:
    temp = _temp(data_dir / name)
    temp.parent.mkdir(parents=True, exist_ok=True)
    temp.write_bytes(content)
    os.replace(temp, data_dir / name)


def _signature(data_dir: Path) -> dict[str, tuple[int, int]]:
    """The data files with time and size. Runs twice for each save, so without Path."""
    out: dict[str, tuple[int, int]] = {}
    with suppress(FileNotFoundError):
        stat = (data_dir / TAGS_FILE).stat()
        out[TAGS_FILE] = (stat.st_mtime_ns, stat.st_size)
    languages = sorted(p.name for p in (data_dir / TRANSLATIONS_FOLDER).glob("*/"))
    for folder in (NOTES_FOLDER, *(f"{TRANSLATIONS_FOLDER}{x}/" for x in languages)):
        with suppress(FileNotFoundError), os.scandir(data_dir / folder) as entries:
            for entry in sorted(entries, key=lambda e: e.name):
                if entry.name.endswith(".json"):
                    with suppress(FileNotFoundError):
                        stat = entry.stat()
                        out[folder + entry.name] = (stat.st_mtime_ns, stat.st_size)
    return out


def _temp(path: Path) -> Path:
    return path.with_name(f".{path.name}.tmp")


class UploadError(ValueError):
    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code


class FilesInvalidError(Exception):
    def __init__(self, errors: tuple[Error, ...]) -> None:
        super().__init__(f"{len(errors)} data file errors")
        self.errors = errors


class Store:
    def __init__(self, repo_dir: Path, new_guid: Callable[[], str]) -> None:
        self.repo_dir = repo_dir
        self.data_dir = repo_dir / "src" / "data"
        self.media_dir = repo_dir / "src" / "media"
        self.uploads_dir = repo_dir / ".cache" / "uploads"
        self.new_guid = new_guid
        self.dataset = Dataset()
        self._index: tuple[Dataset, Index] | None = None
        self.file_errors: tuple[Error, ...] = ()
        self.revision = 0
        self.on_write: Callable[[Result, str, str], None] | None = None
        self._lock = threading.RLock()
        self._signature: dict[str, tuple[int, int]] = {}
        self._encoded: dict[str, bytes] = {}
        self._load()

    def media_files(self) -> list[str]:
        return sorted(p.name for p in self.media_dir.iterdir() if p.is_file())

    def view(self) -> tuple[int, Dataset]:
        with self._lock:
            return self.revision, self.dataset

    @property
    def index(self) -> Index:
        """Made for the first query after a change, because a save must be fast."""
        with self._lock:
            if self._index is None or self._index[0] is not self.dataset:
                self._index = self.dataset, Index(self.dataset)
            return self._index[1]

    def read_files(self) -> dict[str, bytes]:
        return read_data_files(self.data_dir)

    def refresh(self) -> bool:
        with self._lock:
            if _signature(self.data_dir) == self._signature:
                return False
            self._load()
            self.revision += 1
            return True

    @contextmanager
    def locked(self) -> Iterator[None]:
        with self._lock:
            yield

    def canonicalize(self) -> None:
        with self._lock:
            files = self.read_files()
            loaded = decode(files)
            if not isinstance(loaded, LoadErrors):
                for name, content in encode(loaded).items():
                    if files.get(name) != content:
                        write_data_file(self.data_dir, name, content)
            self.refresh()

    def save_upload(self, filename: str, data: bytes) -> str:
        ext = extension_of(filename).lower()
        if ext not in IMAGE_EXTENSIONS:
            raise UploadError("bad_upload", "upload must be a png, jpg or jpeg image")
        if len(data) > MAX_UPLOAD_BYTES:
            raise UploadError(
                "too_large", f"upload too large (limit {MAX_UPLOAD_BYTES} bytes)"
            )
        upload_id = uuid.uuid4().hex + ext
        self.uploads_dir.mkdir(parents=True, exist_ok=True)
        temp = self.uploads_dir / f".{upload_id}.tmp"
        temp.write_bytes(data)
        os.replace(temp, self.uploads_dir / upload_id)
        return upload_id

    def write(
        self, changeset: Changeset, actor: str = "local", message: str = ""
    ) -> Result | Errors:
        with self._lock:
            self.refresh()
            result = self.check(self.dataset, changeset)
            if isinstance(result, Errors):
                return result
            if conflicts := self._rename_conflicts(result.media):
                return Errors(conflicts)
            if not result.dry_run:
                self._commit(result)
                if self.on_write:
                    self.on_write(result, actor, message)
            return result

    def check(self, dataset: Dataset, changeset: Changeset) -> Result | Errors:
        """Applies the changes to these notes, without a write."""
        if self.file_errors:
            raise FilesInvalidError(self.file_errors)
        missing = [
            ChangeError(i, "upload_id", "unknown_upload", f"no upload {op.upload_id!r}")
            for i, op in enumerate(changeset.ops)
            if isinstance(op, SetPicture) and not self._has_upload(op.upload_id)
        ]
        result = apply(dataset, changeset, self.new_guid)
        found = result.errors if isinstance(result, Errors) else ()
        if missing or found:
            return Errors(tuple(sorted((*missing, *found), key=lambda e: e.op)))
        return result

    def upload(self, upload_id: str) -> Path | None:
        if upload_id in ("", ".", "..") or Path(upload_id).name != upload_id:
            return None
        return self.uploads_dir / upload_id

    def _has_upload(self, upload_id: str) -> bool:
        path = self.upload(upload_id)
        return path is not None and path.is_file()

    def _rename_conflicts(
        self, actions: tuple[MediaAction, ...]
    ) -> tuple[ChangeError, ...]:
        sources = {m.name for m in actions if m.kind == "rename"}
        return tuple(
            ChangeError(
                0, "picture", "media_conflict", f"{m.new_name!r} already exists"
            )
            for m in actions
            if m.kind == "rename"
            and m.new_name not in sources
            and (self.media_dir / m.new_name).exists()
        )

    def _load(self) -> None:
        signature = _signature(self.data_dir)
        loaded = decode(self.read_files())
        if isinstance(loaded, LoadErrors):
            self.file_errors = tuple(load_errors(loaded))
        else:
            self.dataset, self.file_errors = loaded, ()
            self._encoded = encode(loaded)
        self._signature = signature

    def _commit(self, result: Result) -> None:
        old = self._encoded
        new = encode_change(self.dataset, old, result.dataset)
        changed = [n for n, content in new.items() if old.get(n) != content]
        removed = old.keys() - new.keys()
        temps: list[Path] = []
        try:
            for name in changed:
                temp = _temp(self.data_dir / name)
                temp.parent.mkdir(parents=True, exist_ok=True)
                temps.append(temp)
                temp.write_bytes(new[name])
            finish = self._stage_media(result.media, temps)
            for name in changed:
                os.replace(_temp(self.data_dir / name), self.data_dir / name)
        except BaseException:
            for temp in temps:
                temp.unlink(missing_ok=True)
            raise
        for name in removed:
            (self.data_dir / name).unlink(missing_ok=True)
        for step in finish:
            step()
        self.dataset, self._encoded = result.dataset, new
        fresh = _signature(self.data_dir)
        for name in removed:
            self._signature.pop(name, None)
        self._signature |= {name: fresh[name] for name in changed if name in fresh}
        self.revision += 1

    def _stage_media(
        self, actions: tuple[MediaAction, ...], temps: list[Path]
    ) -> list[Callable[[], None]]:
        deletes: list[Callable[[], None]] = []
        moves: list[Callable[[], None]] = []
        cleanups: list[Callable[[], None]] = []
        writes: list[Callable[[], None]] = []
        targets = {m.new_name for m in actions if m.kind == "rename"}
        self.uploads_dir.mkdir(parents=True, exist_ok=True)
        for i, m in enumerate(actions):
            path = self.media_dir / m.name
            keep = self.upload(m.keep_as)
            if keep is not None and path.exists():
                shutil.copy2(path, keep)
            if m.kind == "delete":
                deletes.append(partial(path.unlink, missing_ok=True))
            elif m.kind == "rename":
                temp = self.media_dir / f".{i}.rename.tmp"
                temps.append(temp)
                shutil.copy2(path, temp)
                moves.append(partial(os.replace, temp, self.media_dir / m.new_name))
                if m.name not in targets:
                    cleanups.append(partial(path.unlink, missing_ok=True))
            else:
                upload = self.upload(m.upload_id)
                assert upload is not None
                temp = self.media_dir / f".{i}.write.tmp"
                temps.append(temp)
                shutil.copy2(upload, temp)
                writes.append(partial(_finish_write, temp, path, upload))
        return [*deletes, *moves, *cleanups, *writes]


def _finish_write(temp: Path, dest: Path, upload: Path) -> None:
    os.replace(temp, dest)
    upload.unlink(missing_ok=True)
