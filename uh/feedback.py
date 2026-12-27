"""Messages of visitors, until an editor closes them. Not part of the deck data."""

import sqlite3
import threading
import time
from collections.abc import Callable, Iterable, Iterator
from contextlib import closing, contextmanager
from dataclasses import dataclass
from datetime import UTC, datetime
from ipaddress import IPv6Address, ip_address, ip_network
from pathlib import Path

MAX_TEXT = 2000
MAX_CONTACT = 200
WAIT_SECONDS = 10
MAX_MESSAGES = 2000
KEEP_SECONDS = 365 * 24 * 3600


class TooSoonError(Exception):
    pass


class FullError(Exception):
    pass


@dataclass(frozen=True)
class Message:
    id: int
    at: str
    note: str
    text: str
    field: str = ""
    contact: str = ""


class Feedback:
    def __init__(self, path: Path, now: Callable[[], float] = time.time) -> None:
        self._path = path
        self._now = now
        self._lock = threading.Lock()
        # In memory only: the privacy notice says that no address is stored.
        self._sent: dict[str, float] = {}
        with self._db() as db:
            db.execute(
                "CREATE TABLE IF NOT EXISTS feedback (id INTEGER PRIMARY KEY"
                " AUTOINCREMENT, at TEXT NOT NULL, note TEXT NOT NULL,"
                " text TEXT NOT NULL)"
            )
            known = {row[1] for row in db.execute("PRAGMA table_info(feedback)")}
            for column in ("field", "contact"):
                if column not in known:
                    db.execute(
                        f"ALTER TABLE feedback ADD COLUMN {column}"
                        " TEXT NOT NULL DEFAULT ''"
                    )
            if "mailed" not in known:
                # The messages from before this column had a mail of their own.
                db.execute(
                    "ALTER TABLE feedback ADD COLUMN mailed INTEGER NOT NULL DEFAULT 1"
                )
            self._purge(db)

    def add(
        self, address: str, note: str, text: str, field: str = "", contact: str = ""
    ) -> None:
        with self._lock:
            now, client = self._now(), _client_of(address)
            if self._sent.get(client, 0) > now - WAIT_SECONDS:
                raise TooSoonError("please wait 10 seconds between two messages")
            with self._db() as db:
                self._purge(db)
                (stored,) = db.execute("SELECT COUNT(*) FROM feedback").fetchone()
                if stored >= MAX_MESSAGES:
                    raise FullError("there are too many open messages; try again later")
                db.execute(
                    "INSERT INTO feedback (at, note, text, field, contact, mailed)"
                    " VALUES (?, ?, ?, ?, ?, 0)",
                    (_iso(now), note, text, field, contact),
                )
            self._sent[client] = now

    def forget(self) -> None:
        """Drops the addresses that do not have to wait any more."""
        with self._lock:
            oldest = self._now() - WAIT_SECONDS
            self._sent = {c: at for c, at in self._sent.items() if at > oldest}

    def take_due(self, quiet: float, longest: float = KEEP_SECONDS) -> list[Message]:
        """The open messages without a mail, once: `quiet` seconds after the last
        one, or `longest` seconds after the first one."""
        with self._lock, self._db() as db:
            rows = db.execute(
                "SELECT id, at, note, text, field, contact FROM feedback"
                " WHERE mailed = 0 ORDER BY id"
            )
            found = [Message(*row) for row in rows]
            now = self._now()
            if not found or (
                found[-1].at > _iso(now - quiet) and found[0].at > _iso(now - longest)
            ):
                return []
            db.execute("UPDATE feedback SET mailed = 1 WHERE id <= ?", (found[-1].id,))
            return found

    def messages(self) -> list[Message]:
        with self._db() as db:
            self._purge(db)
            rows = db.execute(
                "SELECT id, at, note, text, field, contact FROM feedback ORDER BY id"
            )
            return [Message(*row) for row in rows]

    def close(self, ids: Iterable[int]) -> None:
        with self._db() as db:
            rows = [(id_,) for id_ in ids]
            db.executemany("DELETE FROM feedback WHERE id = ?", rows)

    @contextmanager
    def _db(self) -> Iterator[sqlite3.Connection]:
        with closing(sqlite3.connect(self._path)) as db, db:
            db.execute("PRAGMA secure_delete = ON")
            yield db

    def _purge(self, db: sqlite3.Connection) -> None:
        oldest = _iso(self._now() - KEEP_SECONDS)
        db.execute("DELETE FROM feedback WHERE at < ?", (oldest,))


def _iso(seconds: float) -> str:
    return datetime.fromtimestamp(seconds, UTC).isoformat(timespec="seconds")


def _client_of(address: str) -> str:
    """One household has a whole IPv6 network, so its addresses count as one."""
    try:
        ip = ip_address(address)
    except ValueError:
        return ""
    if isinstance(ip, IPv6Address):
        return str(ip_network((ip, 64), strict=False))
    return address
