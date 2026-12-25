"""Keeps the drafts of all people in SQLite and publishes them."""

import hashlib
import json
import shutil
import sqlite3
import time
from collections.abc import Callable, Iterable, Iterator
from contextlib import closing, contextmanager
from dataclasses import dataclass, replace
from pathlib import Path
from typing import Any

from uh.changeset import ChangeError, Changeset, Errors, Result
from uh.draft import (
    NOTE,
    PICTURE,
    Change,
    Key,
    View,
    after,
    changes_between,
    is_conflict,
    is_settled,
    needs,
    published_value,
    to_changeset,
    view_of,
)
from uh.model import Dataset, Note
from uh.store import Store

KEEP_SECONDS = 365 * 24 * 3600
KEEP_UPLOADS_SECONDS = 7 * 24 * 3600


@dataclass(frozen=True)
class Person:
    id: int
    author: str


@dataclass(frozen=True)
class Draft:
    changes: dict[Key, Change]
    edits: int = 0


@dataclass(frozen=True)
class Pending:
    """An open change, with the published value if that is a conflict."""

    key: Key
    change: Change
    current: Any
    conflict: bool
    blocked: bool


class Drafts:
    def __init__(
        self, path: Path, store: Store, now: Callable[[], float] = time.time
    ) -> None:
        self._path = path
        self._store = store
        self._now = now
        self._views: dict[int, tuple[tuple[int, int], View]] = {}
        with self._db() as db:
            db.execute(
                "CREATE TABLE IF NOT EXISTS draft (person INTEGER PRIMARY KEY,"
                " author TEXT NOT NULL, changes TEXT NOT NULL,"
                " edits INTEGER NOT NULL, at REAL NOT NULL)"
            )
            oldest = now() - KEEP_SECONDS
            db.execute("DELETE FROM draft WHERE at < ?", (oldest,))
        self._clean_uploads()

    def view(self, person: Person) -> tuple[int, Dataset]:
        with self._store.locked():
            draft = self._read(person)
            revision = self._store.revision + draft.edits
            return revision, self._view(person, draft).dataset

    def picture(self, person: Person, name: str) -> Path | None:
        """The file for a picture that is new or has a new name in the draft."""
        with self._store.locked():
            view = self._view(person, self._read(person))
            return self._picture_path(view, name)

    def pending(self, person: Person) -> list[Pending]:
        with self._store.locked():
            return self._pending(self._read(person))

    def write(self, person: Person, changeset: Changeset) -> Result | Errors:
        with self._store.locked():
            draft = self._read(person)
            view = self._view(person, draft)
            result = self._store.check(view.dataset, changeset)
            if isinstance(result, Errors) or result.dry_run:
                return result
            self._keep_pictures(view, result)
            new = after(view, result, self._upload_hash)
            published = self._store.dataset
            changes = changes_between(published, new, draft.changes, self._hash)
            self._save(person, draft, changes)
            return result

    def discard(self, person: Person, keys: Iterable[Key]) -> None:
        with self._store.locked():
            draft = self._read(person)
            gone = set(keys)
            for key in tuple(gone):
                change = draft.changes.get(key)
                if key.field == NOTE and change and change.new is not None:
                    gone |= {k for k in draft.changes if needs(k, key.guid)}
            left = {k: c for k, c in draft.changes.items() if k not in gone}
            self._save(person, draft, left)

    def keep(self, person: Person, keys: Iterable[Key]) -> None:
        """Decides a conflict: the published value counts as seen."""
        with self._store.locked():
            draft = self._read(person)
            changes = dict(draft.changes)
            for key in set(keys) & changes.keys():
                current = published_value(self._store.dataset, key, self._hash)
                changes[key] = replace(changes[key], old=current)
            self._save(person, draft, changes)

    def publish(self, person: Person, message: str) -> Result | Errors:
        with self._store.locked():
            draft = self._read(person)
            pending = self._pending(draft)
            if not pending:
                return _refused("empty_draft", "there is no change to publish")
            if any(p.conflict or p.blocked for p in pending):
                text = "somebody else changed the same; decide each conflict first"
                return _refused("draft_conflict", text)
            view = view_of(self._store.dataset, {p.key: p.change for p in pending})
            changeset = to_changeset(self._store.dataset, view)
            result = self._store.write(changeset, person.author, message)
            if isinstance(result, Result):
                self._save(person, draft, {})
            return result

    def upload_path(self, upload_id: str) -> Path | None:
        path = self._store.upload(upload_id)
        return path if path and path.is_file() else None

    def _pending(self, draft: Draft) -> list[Pending]:
        published = self._store.dataset
        blocked = view_of(published, draft.changes).blocked
        out: list[Pending] = []
        for key, change in draft.changes.items():
            current = published_value(published, key, self._hash)
            if key not in blocked and is_settled(change, current):
                continue
            conflict = is_conflict(change, current)
            out.append(Pending(key, change, current, conflict, key in blocked))
        return out

    def _view(self, person: Person, draft: Draft) -> View:
        state = (self._store.revision, draft.edits)
        known = self._views.get(person.id)
        if known is None or known[0] != state:
            known = (state, view_of(self._store.dataset, draft.changes))
            self._views[person.id] = known
        return known[1]

    def _picture_path(self, view: View, name: str) -> Path | None:
        note = next((n for n in view.dataset.notes if n.picture == name), None)
        if note is None:
            return None
        if note.guid in view.uploads:
            return self.upload_path(view.uploads[note.guid])
        published = self._store.dataset.note(note.guid)
        return self._store.media_dir / published.picture if published else None

    def _keep_pictures(self, view: View, result: Result) -> None:
        for action in result.media:
            keep = self._store.upload(action.keep_as)
            path = self._picture_path(view, action.name)
            if keep and path and path.is_file():
                shutil.copyfile(path, keep)

    def _hash(self, note: Note) -> str:
        return _hash_of(self._store.media_dir / note.picture)

    def _upload_hash(self, upload_id: str) -> str:
        path = self.upload_path(upload_id)
        assert path is not None
        return _hash_of(path)

    def _read(self, person: Person) -> Draft:
        with self._db() as db:
            query = "SELECT changes, edits FROM draft WHERE person = ?"
            row = db.execute(query, (person.id,)).fetchone()
        return Draft(_decode(row[0]), row[1]) if row else Draft({})

    def _save(self, person: Person, draft: Draft, changes: dict[Key, Change]) -> None:
        text = json.dumps({str(k): [c.old, c.new] for k, c in changes.items()})
        with self._db() as db:
            db.execute(
                "INSERT OR REPLACE INTO draft (person, author, changes, edits, at)"
                " VALUES (?, ?, ?, ?, ?)",
                (person.id, person.author, text, draft.edits + 1, self._now()),
            )

    def _clean_uploads(self) -> None:
        with self._db() as db:
            rows = db.execute("SELECT changes FROM draft").fetchall()
        used = {
            change.new["upload"]
            for (text,) in rows
            for key, change in _decode(text).items()
            if key.field == PICTURE and change.new
        }
        oldest = self._now() - KEEP_UPLOADS_SECONDS
        for path in self._store.uploads_dir.glob("*"):
            if path.name not in used and path.stat().st_mtime < oldest:
                path.unlink(missing_ok=True)

    @contextmanager
    def _db(self) -> Iterator[sqlite3.Connection]:
        with closing(sqlite3.connect(self._path)) as db, db:
            db.execute("PRAGMA secure_delete = ON")
            yield db


def _decode(text: str) -> dict[Key, Change]:
    saved: dict[str, tuple[Any, Any]] = json.loads(text)
    return {Key.parse(k): Change(old, new) for k, (old, new) in saved.items()}


def _hash_of(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest() if path.is_file() else ""


def _refused(code: str, message: str) -> Errors:
    return Errors((ChangeError(0, "", code, message),))
