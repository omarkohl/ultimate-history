"""Messages of visitors, until an editor closes them. Not part of the deck data."""

import sqlite3
import threading
import time
from collections.abc import Callable, Iterator
from contextlib import closing, contextmanager
from dataclasses import dataclass
from datetime import UTC, datetime
from ipaddress import IPv6Address, ip_address, ip_network
from pathlib import Path

MAX_TEXT = 2000
MAX_CONTACT = 200
WINDOW_SECONDS = 3600
PER_CLIENT = 5
PER_WINDOW = 100
KEEP_SECONDS = 365 * 24 * 3600


class TooManyError(Exception):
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
        self._sent: list[tuple[float, str]] = []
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
            self._purge(db)

    def add(
        self, address: str, note: str, text: str, field: str = "", contact: str = ""
    ) -> None:
        with self._lock:
            self._count(_client_of(address))
            with self._db() as db:
                self._purge(db)
                db.execute(
                    "INSERT INTO feedback (at, note, text, field, contact)"
                    " VALUES (?, ?, ?, ?, ?)",
                    (_iso(self._now()), note, text, field, contact),
                )

    def messages(self) -> list[Message]:
        with self._db() as db:
            self._purge(db)
            rows = db.execute(
                "SELECT id, at, note, text, field, contact FROM feedback ORDER BY id"
            )
            return [Message(*row) for row in rows]

    def close(self, id_: int) -> bool:
        with self._db() as db:
            found = db.execute("DELETE FROM feedback WHERE id = ?", (id_,))
            return found.rowcount > 0

    def _count(self, client: str) -> None:
        now = self._now()
        self._sent = [s for s in self._sent if s[0] > now - WINDOW_SECONDS]
        own = sum(1 for _, c in self._sent if c == client)
        if own >= PER_CLIENT or len(self._sent) >= PER_WINDOW:
            raise TooManyError("too many messages, please try again in an hour")
        self._sent.append((now, client))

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
