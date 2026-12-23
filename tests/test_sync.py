import json
import re
import shutil
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from tests.factories import make_repo
from uh.app import create_app, create_store
from uh.cli import sync_command
from uh.codec import decode, encode
from uh.model import Dataset
from uh.sync import SyncError, import_anki, sync

ROOT = Path(__file__).resolve().parent.parent
PORT = 8765
ORIGIN = f"http://127.0.0.1:{PORT}"


@pytest.fixture
def repo(tmp_path: Path) -> Path:
    shutil.copytree(ROOT / "src", tmp_path / "src")
    shutil.copytree(ROOT / "recipes", tmp_path / "recipes")
    return tmp_path


def assert_canonical(repo: Path) -> Dataset:
    files = {p.name: p.read_bytes() for p in (repo / "src" / "data").glob("*.csv")}
    ds = decode(files)
    assert isinstance(ds, Dataset)
    assert encode(ds) == files
    return ds


def test_sync_exports_imports_and_leaves_canonical_valid_files(repo: Path) -> None:
    before = create_store(repo).dataset
    result = sync(create_store(repo))
    assert result.errors == ()
    assert (repo / "build" / "Ultimate_History").is_dir()
    assert assert_canonical(repo) == before


def test_import_anki_takes_edits_made_in_the_exported_deck(repo: Path) -> None:
    sync(create_store(repo))
    store = create_store(repo)
    person = next(
        n
        for n in store.dataset.notes
        if n.type == "person" and re.fullmatch(r"[A-Za-z ]{12,}", n.known_for)
    )
    deck = repo / "build" / "Ultimate_History" / "deck.json"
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


def test_sync_reports_a_failing_brain_brew_run(tmp_path: Path) -> None:
    store = create_store(make_repo(tmp_path / "bare"))
    with pytest.raises(SyncError):
        sync(store)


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


def test_sync_times_out_instead_of_hanging(
    repo: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr("uh.sync.TIMEOUT_SECONDS", 0.01)
    with pytest.raises(SyncError, match="timed out"):
        sync(create_store(repo))


def test_sync_reports_a_missing_brain_brew(
    repo: Path, monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    monkeypatch.setattr(sys, "executable", str(tmp_path / "nowhere" / "python"))
    with pytest.raises(SyncError, match="could not start"):
        sync(create_store(repo))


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
