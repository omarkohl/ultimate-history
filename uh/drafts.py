"""Keeps the drafts of all people in SQLite and publishes them."""

import hashlib
import json
import shutil
import sqlite3
import time
import uuid
from collections.abc import Callable, Iterable, Iterator
from contextlib import closing, contextmanager
from dataclasses import asdict, dataclass, field, replace
from pathlib import Path
from typing import Any

from uh.changeset import Changeset, Errors, Result
from uh.codec import source_label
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
MAX_CACHED_VIEWS = 50
MAX_DRAFT_CHARS = 1_000_000
MAX_UPLOADS_BYTES = 500_000_000


class DraftError(Exception):
    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code


@dataclass(frozen=True)
class Person:
    id: int
    login: str
    author: str
    is_editor: bool


@dataclass(frozen=True)
class Outcome:
    accepted: int
    rejected: list[str]
    comment: str


@dataclass(frozen=True)
class Draft:
    changes: dict[Key, Change] = field(default_factory=dict)
    sent_at: float | None = None
    message: str = ""
    outcome: Outcome | None = None


@dataclass(frozen=True)
class Pending:
    """An open change, with the published value if that is a conflict."""

    key: Key
    change: Change
    current: Any
    conflict: bool
    blocked: bool


@dataclass(frozen=True)
class Review:
    person: Person
    draft: Draft
    version: str
    dataset: Dataset
    pending: list[Pending]


class Drafts:
    def __init__(
        self, path: Path, store: Store, now: Callable[[], float] = time.time
    ) -> None:
        self._path = path
        self._store = store
        self._now = now
        self._views: dict[int, tuple[tuple[int, int], View]] = {}
        # A new process has a new boot ID, so the numbers can start again.
        self._edits: dict[int, int] = {}
        self._boot = uuid.uuid4().hex[:8]
        with self._db() as db:
            db.execute(
                "CREATE TABLE IF NOT EXISTS draft (person INTEGER PRIMARY KEY,"
                " login TEXT NOT NULL, author TEXT NOT NULL, changes TEXT NOT NULL,"
                " at REAL NOT NULL, sent_at REAL, message TEXT NOT NULL,"
                " outcome TEXT)"
            )
            oldest = now() - KEEP_SECONDS
            db.execute("DELETE FROM draft WHERE at < ?", (oldest,))
        self._clean_uploads()

    def view(self, person: Person) -> tuple[int, Dataset]:
        with self._store.locked():
            draft = self._read(person)
            revision = self._store.revision + self._edits.get(person.id, 0)
            return revision, self._view(person, draft).dataset

    def picture(self, person: Person, name: str) -> Path | None:
        """The file for a picture that is new or has a new name in the draft."""
        with self._store.locked():
            view = self._view(person, self._read(person))
            return self._picture_path(view, name)

    def draft(self, person: Person) -> tuple[Draft, list[Pending]]:
        with self._store.locked():
            draft = self._read(person)
            return draft, self._pending(draft)

    def write(self, person: Person, changeset: Changeset) -> Result | Errors:
        with self._store.locked():
            draft = self._open(person)
            view = self._view(person, draft)
            result = self._store.check(view.dataset, changeset)
            if isinstance(result, Errors) or result.dry_run:
                return result
            self._keep_pictures(person, view, result)
            new = after(view, result, self._upload_hash)
            published = self._store.dataset
            changes = changes_between(published, new, draft.changes, self._hash)
            self._save(person, replace(draft, changes=changes))
            return result

    def discard(self, person: Person, keys: Iterable[Key]) -> None:
        with self._store.locked():
            draft = self._open(person)
            gone = set(keys)
            for key in tuple(gone):
                change = draft.changes.get(key)
                if key.field == NOTE and change and change.new is not None:
                    gone |= {k for k in draft.changes if needs(k, key.guid)}
            left = {k: c for k, c in draft.changes.items() if k not in gone}
            self._save(person, replace(draft, changes=left))

    def keep(self, person: Person, keys: Iterable[Key]) -> None:
        """Decides a conflict: the published value counts as seen."""
        with self._store.locked():
            draft = self._open(person)
            changes = dict(draft.changes)
            for key in set(keys) & changes.keys():
                current = published_value(self._store.dataset, key, self._hash)
                changes[key] = replace(changes[key], old=current)
            self._save(person, replace(draft, changes=changes))

    def publish(self, person: Person, message: str) -> Result | Errors:
        with self._store.locked():
            pending = self._ready(self._open(person))
            result = self._write(pending, person, message)
            if isinstance(result, Result):
                self._save(person, Draft())
            return result

    def send(self, person: Person, message: str) -> None:
        with self._store.locked():
            draft = self._open(person)
            self._ready(draft)
            sent = replace(draft, sent_at=self._now(), message=message, outcome=None)
            self._save(person, sent)

    def take_back(self, person: Person) -> None:
        with self._store.locked():
            self._save(person, replace(self._read(person), sent_at=None))

    def dismiss(self, person: Person) -> None:
        with self._store.locked():
            self._save(person, replace(self._read(person), outcome=None))

    def reviews(self) -> list[Review]:
        with self._store.locked(), self._db() as db:
            rows = db.execute(
                "SELECT person, login, author FROM draft WHERE sent_at IS NOT NULL"
                " ORDER BY sent_at"
            ).fetchall()
            people = [Person(i, login, author, False) for i, login, author in rows]
            return [self._review(p) for p in people]

    def decide(
        self, id_: int, version: str, accept: Iterable[Key], comment: str, trailer: str
    ) -> int:
        """Publishes the accepted changes; the rest goes. Returns their number."""
        with self._store.locked():
            review = next((r for r in self.reviews() if r.person.id == id_), None)
            if review is None or review.version != version:
                text = "the suggestion or the notes changed; look at them again"
                raise DraftError("version_conflict", text)
            wanted = set(accept)
            accepted = [p for p in review.pending if p.key in wanted]
            if accepted:
                message = f"{review.draft.message}\n\n{trailer}"
                result = self._write(accepted, review.person, message)
                if isinstance(result, Errors):
                    raise DraftError(result.errors[0].code, result.errors[0].message)
            rejected = [
                self._label(review.dataset, p.key)
                for p in review.pending
                if p.key not in wanted
            ]
            outcome = Outcome(len(accepted), rejected, comment)
            self._save(review.person, Draft(outcome=outcome))
            return len(accepted)

    def check_space(self, person: Person, size: int = 0) -> None:
        """Editors are trusted; other people must not fill the disk."""
        files = self._store.uploads_dir.glob("*")
        if not person.is_editor and (
            sum(p.stat().st_size for p in files) + size > MAX_UPLOADS_BYTES
        ):
            raise DraftError("too_many", "no space for more pictures; try later")

    def upload_path(self, upload_id: str) -> Path | None:
        path = self._store.upload(upload_id)
        return path if path and path.is_file() else None

    def _open(self, person: Person) -> Draft:
        draft = self._read(person)
        if draft.sent_at is not None:
            text = "your draft is in review; take it back to change it"
            raise DraftError("draft_sent", text)
        return draft

    def _ready(self, draft: Draft) -> list[Pending]:
        pending = self._pending(draft)
        if not pending:
            raise DraftError("empty_draft", "there is no change")
        if any(p.conflict or p.blocked for p in pending):
            text = "somebody else changed the same; decide each conflict first"
            raise DraftError("draft_conflict", text)
        return pending

    def _write(
        self, pending: list[Pending], person: Person, message: str
    ) -> Result | Errors:
        view = view_of(self._store.dataset, {p.key: p.change for p in pending})
        if view.blocked:
            text = "a change needs a note that is not there; accept the new note too"
            raise DraftError("needs_note", text)
        changeset = to_changeset(self._store.dataset, view)
        return self._store.write(changeset, person.author, message)

    def _review(self, person: Person) -> Review:
        draft = self._read(person)
        edits = self._edits.get(person.id, 0)
        version = f"{self._boot}-{self._store.revision}-{edits}"
        dataset = self._view(person, draft).dataset
        return Review(person, draft, version, dataset, self._pending(draft))

    def _label(self, dataset: Dataset, key: Key) -> str:
        def name(guid: str) -> str:
            note = dataset.note(guid) or self._store.dataset.note(guid)
            return (note.name or source_label(note)) if note else "a deleted note"

        what = f"relation to {name(key.target)}" if key.target else key.field
        return f"{name(key.guid)}: {what.replace('_', ' ')}"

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
        state = (self._store.revision, self._edits.get(person.id, 0))
        known = self._views.get(person.id)
        if known is None or known[0] != state:
            known = (state, view_of(self._store.dataset, draft.changes))
            if len(self._views) >= MAX_CACHED_VIEWS:
                self._views.clear()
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

    def _keep_pictures(self, person: Person, view: View, result: Result) -> None:
        if any(a.keep_as for a in result.media):
            self.check_space(person)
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
            query = "SELECT changes, sent_at, message, outcome FROM draft"
            row = db.execute(f"{query} WHERE person = ?", (person.id,)).fetchone()
        if row is None:
            return Draft()
        outcome = Outcome(**json.loads(row[3])) if row[3] else None
        return Draft(_decode(row[0]), row[1], row[2], outcome)

    def _save(self, person: Person, draft: Draft) -> None:
        text = json.dumps({str(k): [c.old, c.new] for k, c in draft.changes.items()})
        if not person.is_editor and len(text) > MAX_DRAFT_CHARS:
            raise DraftError("draft_too_large", "the draft is too large; send it first")
        outcome = json.dumps(asdict(draft.outcome)) if draft.outcome else None
        with self._db() as db:
            db.execute("DELETE FROM draft WHERE person = ?", (person.id,))
            if draft.changes or outcome:
                db.execute(
                    "INSERT INTO draft (person, login, author, changes, at, sent_at,"
                    " message, outcome) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                    (
                        person.id,
                        person.login,
                        person.author,
                        text,
                        self._now(),
                        draft.sent_at,
                        draft.message,
                        outcome,
                    ),
                )
        self._edits[person.id] = self._edits.get(person.id, 0) + 1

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
