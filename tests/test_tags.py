import csv
from pathlib import Path

DATA = Path(__file__).resolve().parent.parent / "src" / "data"


def read_rows(name: str) -> list[dict[str, str]]:
    with (DATA / name).open(encoding="utf-8", newline="") as f:
        return list(csv.DictReader(f))


def test_every_used_tag_is_in_the_vocabulary() -> None:
    vocabulary = {row["name"] for row in read_rows("tags.csv")}
    used = {
        tag
        for name in ("person.csv", "event.csv", "qa.csv", "cloze.csv", "period.csv")
        for row in read_rows(name)
        for tag in row["tags"].split(", ")
        if tag
    }
    assert used - vocabulary == set()


def test_vocabulary_is_sorted_without_duplicates() -> None:
    names = [row["name"] for row in read_rows("tags.csv")]
    assert names == sorted(set(names), key=str.lower)
