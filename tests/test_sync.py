import csv
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient

from tests.factories import (
    PERIOD,
    REGION,
    cloze,
    dataset,
    event,
    make_repo,
    period,
    person,
    qa,
)
from uh.app import create_app, create_store
from uh.cli import sync_command
from uh.codec import decode, encode
from uh.model import Dataset, Relation, note_id
from uh.sync import SyncError, import_anki, sync

ROOT = Path(__file__).resolve().parent.parent
DECK = Path("build", "Ultimate_History")
PORT = 8765
ORIGIN = f"http://127.0.0.1:{PORT}"


@pytest.fixture
def repo(tmp_path: Path) -> Path:
    shutil.copytree(ROOT / "src", tmp_path / "src")
    shutil.copytree(ROOT / "recipes", tmp_path / "recipes")
    return tmp_path


def small_repo(tmp_path: Path, ds: Dataset | None = None) -> Path:
    repo = make_repo(tmp_path, ds)
    for folder in ("headers", "note_models"):
        shutil.copytree(ROOT / "src" / folder, repo / "src" / folder)
    return repo


def exported(repo: Path) -> dict[str, Any]:
    deck: dict[str, Any] = json.loads((repo / DECK / "deck.json").read_text())
    return deck


def anki_note(deck: dict[str, Any], guid: str) -> tuple[str, dict[str, str]]:
    note = next(n for n in deck["notes"] if n["guid"] == guid)
    models = {m["crowdanki_uuid"]: m for m in deck["note_models"]}
    model = models[note["note_model_uuid"]]
    names = [f["name"] for f in model["flds"]]
    return model["name"], dict(zip(names, note["fields"], strict=True))


def media_of(folder: Path) -> dict[str, bytes]:
    return {p.name: p.read_bytes() for p in folder.iterdir()}


def assert_canonical(repo: Path) -> Dataset:
    files = {p.name: p.read_bytes() for p in (repo / "src" / "data").glob("*.csv")}
    ds = decode(files)
    assert isinstance(ds, Dataset)
    assert encode(ds) == files
    return ds


def test_sync_writes_the_same_deck_as_brain_brew(repo: Path) -> None:
    recipe = ROOT / "tests" / "brain_brew_export.yaml"
    brainbrew = Path(sys.executable).parent / "brainbrew"
    subprocess.run([brainbrew, "run", recipe], cwd=repo, check=True)
    expected = (repo / DECK).rename(repo / "expected")

    assert sync(create_store(repo)).errors == ()

    theirs = json.loads((expected / "deck.json").read_text())
    for note in theirs["notes"]:
        assert note["fields"][-1] == ""
        note["fields"][-1] = note_id(note["guid"])
    lines = (repo / DECK / "deck.json").read_text().splitlines()
    their_lines = json.dumps(theirs, indent=4, ensure_ascii=False).splitlines()
    assert [p for p in zip(lines, their_lines, strict=True) if p[0] != p[1]] == []
    assert media_of(repo / DECK / "media") == media_of(expected / "media")


def test_a_period_has_the_same_fields_as_an_event(tmp_path: Path) -> None:
    repo = small_repo(tmp_path)

    sync(create_store(repo))

    fields = {m["name"]: m["flds"] for m in exported(repo)["note_models"]}
    assert fields["Ultimate History | Period"] == fields["Ultimate History | Event"]


def test_sync_writes_each_note_with_the_fields_of_its_note_type(tmp_path: Path) -> None:
    repo = small_repo(
        tmp_path,
        dataset(
            person("p1", "Test Person A", picture="a b.jpg", picture_alt="A face"),
            person("p2", "Test Person B"),
            event("e1", "Test Event A"),
            qa("q1"),
            relations=(
                Relation("p1", "p2", "friend", important=True),
                Relation("p1", "e1", "was there"),
            ),
        ),
    )
    (repo / "src" / "media" / "a b.jpg").write_bytes(b"jpg")

    sync(create_store(repo))

    deck = exported(repo)
    assert deck["name"] == "Ultimate History"
    assert "Version" in deck["desc"]
    kind, fields = anki_note(deck, "p1")
    assert kind == "Ultimate History | Person"
    assert fields["Name"] == "Test Person A"
    assert fields["Date of Death"] == "1850"
    assert fields["Picture"] == '<img alt="A face" src="a b.jpg">'
    assert fields["Related Person 1"] == "Test Person B (1800–1850): friend"
    assert fields["Related Event 1"] == ""
    kind, fields = anki_note(deck, "q1")
    assert kind == "Ultimate History | QA"
    filled = {name: value for name, value in fields.items() if value}
    assert filled == {"Question": "Q?", "Answer": "A", "ID": note_id("q1")}
    assert {tuple(n["tags"]) for n in deck["notes"]} == {(PERIOD, REGION)}


def test_the_id_in_the_last_field_opens_the_note_in_the_app(tmp_path: Path) -> None:
    ds = dataset(
        person("a#b/c?", "Test Person A"),
        event("e1", "Test Event A"),
        qa("q1"),
        cloze("c1"),
        period("t1", "Test Period A"),
    )
    repo = small_repo(tmp_path, ds)
    client = TestClient(create_app(repo, PORT, ui=False), base_url=ORIGIN)
    client.post("/api/sync")
    deck = exported(repo)
    assert len(deck["notes"]) == len(deck["note_models"]) == 5
    for note in deck["notes"]:
        name, value = list(anki_note(deck, note["guid"])[1].items())[-1]
        assert name == "ID"
        assert client.get(f"/api/notes/{value}").json()["guid"] == note["guid"]


def test_sync_makes_the_media_of_the_deck_equal_to_the_source(tmp_path: Path) -> None:
    repo = small_repo(tmp_path)
    source = repo / "src" / "media"
    (source / "a.jpg").write_bytes(b"old")
    (source / "b.jpg").write_bytes(b"gone later")
    sync(create_store(repo))
    assert exported(repo)["media_files"] == ["a.jpg", "b.jpg"]

    (source / "a.jpg").write_bytes(b"new")
    (source / "b.jpg").unlink()
    sync(create_store(repo))

    assert exported(repo)["media_files"] == ["a.jpg"]
    assert media_of(repo / DECK / "media") == {"a.jpg": b"new"}


def test_sync_gives_new_rows_a_guid(tmp_path: Path) -> None:
    repo = small_repo(tmp_path)
    file = repo / "src" / "data" / "qa.csv"
    old = file.read_text()
    row = old.splitlines()[1]
    assert row.startswith('"q1","Q?"')
    new = [row.replace('"q1","Q?"', f'"","New {i}?"') for i in (1, 2)]
    file.write_text("\n".join([old.rstrip("\n"), *new, ""]))

    assert sync(create_store(repo)).errors == ()

    guids = {r["question"]: r["guid"] for r in csv.DictReader(file.open())}
    assert guids["Q?"] == "q1"
    assert len(guids["New 1?"]) > 5
    assert len({*guids.values(), ""}) == 4
    assert anki_note(exported(repo), guids["New 2?"])[1]["Question"] == "New 2?"


def test_sync_does_not_export_files_that_cannot_be_loaded(tmp_path: Path) -> None:
    repo = small_repo(tmp_path)
    file = repo / "src" / "data" / "person.csv"
    file.write_text(file.read_text().replace("Test Person B (", "Nobody ("))
    result = sync(create_store(repo))
    assert [e.code for e in result.errors] == ["unknown_reference"]
    assert not (repo / DECK).exists()


def test_sync_leaves_canonical_valid_files(repo: Path) -> None:
    before = create_store(repo).dataset
    file = repo / "src" / "data" / "qa.csv"
    file.write_bytes(file.read_bytes().replace(b'"', b"", 2))
    assert sync(create_store(repo)).errors == ()
    assert assert_canonical(repo) == before


def test_import_anki_of_the_exported_deck_changes_nothing(repo: Path) -> None:
    store = create_store(repo)
    before = store.dataset
    sync(store)
    assert import_anki(store).errors == ()
    assert assert_canonical(repo) == before


def test_import_anki_takes_edits_made_in_the_exported_deck(repo: Path) -> None:
    sync(create_store(repo))
    store = create_store(repo)
    person = next(
        n
        for n in store.dataset.notes
        if n.type == "person" and re.fullmatch(r"[A-Za-z ]{12,}", n.known_for)
    )
    deck = repo / DECK / "deck.json"
    text = deck.read_text()
    assert json.dumps(person.known_for)[1:-1] in text
    deck.write_text(text.replace(person.known_for, "Edited in Anki", 1))

    revision = store.revision
    assert import_anki(store).errors == ()

    edited = store.dataset.note(person.guid)
    assert edited is not None
    assert edited.known_for == "Edited in Anki"
    assert store.revision > revision
    assert_canonical(repo)


def test_a_failing_run_is_reported(tmp_path: Path) -> None:
    store = create_store(make_repo(tmp_path / "bare"))
    with pytest.raises(SyncError, match="export failed"):
        sync(store)
    with pytest.raises(SyncError, match="brain-brew anki_to_source failed"):
        import_anki(store)


def test_sync_endpoint_returns_the_validation_result(repo: Path) -> None:
    client = TestClient(create_app(repo, PORT, ui=False), base_url=ORIGIN)
    response = client.post("/api/sync")
    assert response.status_code == 200
    assert response.json() == {"errors": []}
    assert client.post("/api/import-anki").json() == {"errors": []}


def test_sync_endpoint_reports_a_failing_run(tmp_path: Path) -> None:
    client = TestClient(
        create_app(make_repo(tmp_path / "bare"), PORT, ui=False), base_url=ORIGIN
    )
    response = client.post("/api/sync")
    assert response.status_code == 500
    assert response.json()["errors"][0]["code"] == "sync_failed"


def test_import_anki_times_out_instead_of_hanging(
    repo: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr("uh.sync.TIMEOUT_SECONDS", 0.01)
    with pytest.raises(SyncError, match="timed out"):
        import_anki(create_store(repo))


def test_import_anki_reports_a_missing_brain_brew(
    repo: Path, monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    monkeypatch.setattr(sys, "executable", str(tmp_path / "nowhere" / "python"))
    with pytest.raises(SyncError, match="could not start"):
        import_anki(create_store(repo))


def test_status_keeps_the_last_sync_result(repo: Path, tmp_path: Path) -> None:
    client = TestClient(create_app(repo, PORT, ui=False), base_url=ORIGIN)
    assert client.get("/api/status").json()["last_sync"] is None
    client.post("/api/sync")
    last = client.get("/api/status").json()["last_sync"]
    assert last["ok"] is True
    assert last["error_count"] == 0
    broken = TestClient(
        create_app(make_repo(tmp_path / "bare"), PORT, ui=False), base_url=ORIGIN
    )
    broken.post("/api/sync")
    last = broken.get("/api/status").json()["last_sync"]
    assert last["ok"] is False
    assert "failed" in last["message"]


def test_sync_command_exit_codes(
    repo: Path, tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    assert sync_command(create_store(repo)) == 0
    assert sync_command(create_store(make_repo(tmp_path / "bare"))) == 1
    assert "failed" in capsys.readouterr().out
