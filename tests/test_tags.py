import json
from pathlib import Path

DATA = Path(__file__).resolve().parent.parent / "src" / "data"


def test_every_used_tag_is_in_the_vocabulary() -> None:
    vocabulary = json.loads((DATA / "tags.json").read_text(encoding="utf-8"))
    used = {
        tag
        for file in (DATA / "notes").iterdir()
        for tag in json.loads(file.read_text(encoding="utf-8"))["tags"]
    }
    assert used - vocabulary.keys() == set()


def test_vocabulary_is_sorted_without_duplicates() -> None:
    text = (DATA / "tags.json").read_text(encoding="utf-8")
    names = [name for name, _ in json.loads(text, object_pairs_hook=list)]
    assert names == sorted(set(names), key=str.lower)
