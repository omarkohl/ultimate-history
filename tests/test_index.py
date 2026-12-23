import time

import pytest

from tests.factories import dataset, event, person, qa
from uh.index import MAX_ROWS, Index, QueryError
from uh.model import Dataset, Relation, Tag


def sample() -> Dataset:
    ds = dataset(
        person("p1", "Test Person A", date_start="c. 1,700,000 BCE", date_end="44 BCE"),
        person("p2", "Test Person B", date_start="1800", date_end="bad"),
        event("e1", "Test Event A"),
        qa("q1"),
        relations=(
            Relation("p1", "p2", "to b", True),
            Relation("p2", "e1", "to e", False),
            Relation("e1", "p1", "back", True),
        ),
    )
    return Dataset(ds.notes, ds.relations, (*ds.tags, Tag("UH::Theme::Art", "Art")))


def test_notes_are_queryable_with_derived_years() -> None:
    result = Index(sample()).query(
        "SELECT name, year_start, year_end FROM note "
        "WHERE type = 'person' ORDER BY name"
    )
    assert result.columns == ["name", "year_start", "year_end"]
    assert result.rows == [
        ("Test Person A", -1700000, -44),
        ("Test Person B", 1800, None),
    ]


def test_relations_tags_and_versions_are_indexed() -> None:
    ds = sample()
    index = Index(ds)
    rows = index.query(
        "SELECT source_guid, target_guid, description, important "
        "FROM relation ORDER BY source_guid"
    ).rows
    assert rows == [
        ("e1", "p1", "back", 1),
        ("p1", "p2", "to b", 1),
        ("p2", "e1", "to e", 0),
    ]
    assert index.query("SELECT count(*) FROM note_tag WHERE guid = 'p1'").rows == [(2,)]
    assert ("UH::Theme::Art", "Art") in index.query(
        "SELECT name, description FROM tag"
    ).rows
    assert index.query("SELECT version FROM note WHERE guid = 'p1'").rows == [
        (ds.version("p1"),)
    ]


def test_recursive_cte_walks_the_graph() -> None:
    sql = """
        WITH RECURSIVE reach(guid) AS (
            SELECT 'p1'
            UNION
            SELECT r.target_guid FROM relation r
            JOIN reach ON r.source_guid = reach.guid
        )
        SELECT guid FROM reach ORDER BY guid
    """
    assert Index(sample()).query(sql).rows == [("e1",), ("p1",), ("p2",)]


@pytest.mark.parametrize(
    "sql",
    [
        "INSERT INTO tag VALUES ('x', 'y')",
        "UPDATE note SET name = 'x'",
        "DELETE FROM note",
        "DROP TABLE note",
        "CREATE TABLE t (a)",
        "ATTACH DATABASE ':memory:' AS other",
        "PRAGMA writable_schema = 1",
        "PRAGMA query_only = 0",
        "SELECT 1; DELETE FROM note",
    ],
)
def test_writes_and_other_statements_are_refused(sql: str) -> None:
    index = Index(sample())
    with pytest.raises(QueryError):
        index.query(sql)
    assert index.query("SELECT count(*) FROM note").rows == [(4,)]


def test_endless_query_is_stopped() -> None:
    index = Index(sample(), time_limit=0.2)
    with pytest.raises(QueryError, match="time"):
        index.query(
            "WITH RECURSIVE r(n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM r) "
            "SELECT count(*) FROM r"
        )
    assert index.query("SELECT 1").rows == [(1,)]


def test_syntax_errors_are_query_errors() -> None:
    with pytest.raises(QueryError, match="syntax"):
        Index(sample()).query("SELEC 1")


@pytest.mark.parametrize(
    "sql",
    [
        "SELECT length(randomblob(1000000000))",
        "SELECT hex(zeroblob(400000000))",
        "SELECT zeroblob(300000000) FROM note",
    ],
)
def test_huge_values_are_refused_quickly(sql: str) -> None:
    index = Index(sample())
    start = time.monotonic()
    with pytest.raises(QueryError):
        index.query(sql)
    assert time.monotonic() - start < 2


def test_results_are_capped() -> None:
    index = Index(sample())
    sql = (
        "WITH RECURSIVE r(n) AS (SELECT 1 UNION ALL SELECT n + 1 FROM r LIMIT {}) "
        "SELECT n FROM r"
    )
    assert len(index.query(sql.format(MAX_ROWS)).rows) == MAX_ROWS
    with pytest.raises(QueryError, match="rows"):
        index.query(sql.format(MAX_ROWS + 1))


@pytest.mark.parametrize(
    "sql", ["SELECT fts3_tokenizer('simple')", "SELECT load_extension('x')"]
)
def test_dangerous_functions_are_refused(sql: str) -> None:
    with pytest.raises(QueryError):
        Index(sample()).query(sql)
