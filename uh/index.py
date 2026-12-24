import sqlite3
import threading
import time
from dataclasses import dataclass

from uh.dates import year_of
from uh.model import Dataset

SCHEMA = """
CREATE TABLE note (
    guid TEXT PRIMARY KEY,
    type TEXT CHECK (type IN ('person', 'event', 'qa', 'cloze', 'period')),
    name TEXT, known_for TEXT, summary TEXT,
    date_start TEXT, date_end TEXT,
    year_start INT, year_end INT,
    picture TEXT, picture_alt TEXT,
    question TEXT, answer TEXT, text TEXT,
    notes TEXT, source_license TEXT,
    version TEXT
);
CREATE TABLE relation (
    source_guid TEXT, target_guid TEXT, description TEXT, important BOOLEAN,
    one_way BOOLEAN,
    PRIMARY KEY (source_guid, target_guid)
);
CREATE TABLE note_tag (guid TEXT, tag TEXT);
CREATE TABLE tag (name TEXT PRIMARY KEY, description TEXT);
"""
_ALLOWED_ACTIONS = {
    sqlite3.SQLITE_SELECT,
    sqlite3.SQLITE_READ,
    sqlite3.SQLITE_FUNCTION,
    sqlite3.SQLITE_RECURSIVE,
}


MAX_ROWS = 10_000
MAX_VALUE_BYTES = 10_000_000
FORBIDDEN_FUNCTIONS = {"fts3_tokenizer", "load_extension"}


class QueryError(Exception):
    pass


@dataclass(frozen=True)
class QueryResult:
    columns: list[str]
    rows: list[tuple[object, ...]]


def _year(raw: str) -> int | None:
    try:
        return year_of(raw)
    except ValueError:
        return None


def _authorize(action: int, _arg1: str | None, name: str | None, *_: object) -> int:
    if (
        action == sqlite3.SQLITE_FUNCTION
        and (name or "").lower() in FORBIDDEN_FUNCTIONS
    ):
        return sqlite3.SQLITE_DENY
    return sqlite3.SQLITE_OK if action in _ALLOWED_ACTIONS else sqlite3.SQLITE_DENY


class Index:
    def __init__(self, dataset: Dataset, time_limit: float = 1.0) -> None:
        self._time_limit = time_limit
        self._lock = threading.Lock()
        self._db = sqlite3.connect(":memory:", check_same_thread=False)
        self._db.executescript(SCHEMA)
        self._db.executemany(
            "INSERT INTO note VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            [
                (
                    n.guid,
                    n.type,
                    n.name,
                    n.known_for,
                    n.summary,
                    n.date_start,
                    n.date_end,
                    _year(n.date_start),
                    _year(n.date_end),
                    n.picture,
                    n.picture_alt,
                    n.question,
                    n.answer,
                    n.text,
                    n.notes,
                    n.source_license,
                    dataset.version(n.guid),
                )
                for n in dataset.notes
            ],
        )
        self._db.executemany(
            "INSERT INTO relation VALUES (?,?,?,?,?)",
            [
                (r.source, r.target, r.description, r.important, r.one_way)
                for r in dataset.relations
            ],
        )
        self._db.executemany(
            "INSERT INTO note_tag VALUES (?,?)",
            [(n.guid, t) for n in dataset.notes for t in n.tags],
        )
        self._db.executemany(
            "INSERT INTO tag VALUES (?,?)",
            [(t.name, t.description) for t in dataset.tags],
        )
        self._db.commit()
        self._db.set_authorizer(_authorize)
        self._db.setlimit(sqlite3.SQLITE_LIMIT_LENGTH, MAX_VALUE_BYTES)

    def close(self) -> None:
        self._db.close()

    def __del__(self) -> None:
        db = getattr(self, "_db", None)
        if db is not None:
            db.close()

    def query(self, sql: str) -> QueryResult:
        with self._lock:
            deadline = time.monotonic() + self._time_limit
            self._db.set_progress_handler(
                lambda: int(time.monotonic() > deadline), 1000
            )
            try:
                cursor = self._db.execute(sql)
                rows = cursor.fetchmany(MAX_ROWS + 1)
                if len(rows) > MAX_ROWS:
                    raise QueryError(f"result has more than {MAX_ROWS} rows; add LIMIT")
                columns = [d[0] for d in cursor.description or ()]
            except sqlite3.OperationalError as e:
                if "interrupted" in str(e):
                    raise QueryError(
                        f"query stopped: time limit {self._time_limit}s"
                    ) from e
                kind = "syntax error" if "syntax" in str(e) else "query error"
                raise QueryError(f"{kind}: {e}") from e
            except sqlite3.Error as e:
                raise QueryError(f"query error: {e}") from e
            finally:
                self._db.set_progress_handler(None, 0)
        return QueryResult(columns, rows)
