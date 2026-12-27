import json
import shutil
import subprocess
import sys
from collections.abc import Callable
from pathlib import Path
from typing import Any

import pytest
from anki.collection import (
    Collection,
    DeckIdLimit,
    ExportAnkiPackageOptions,
)

from tests.factories import dataset, event, person
from tests.test_sync import small_repo
from uh.app import create_store
from uh.codec import encode
from uh.crowdanki import deck_folder
from uh.model import Dataset, Language
from uh.sync import sync

ROOT = Path(__file__).resolve().parent.parent
OLD_DATE, NEW_DATE = 1_700_000_000, 1_710_000_000
Change = Callable[[dict[str, Any]], None]


class Profile:
    """An Anki profile that gets the deck of the repo and exports it as a release."""

    def __init__(self, folder: Path) -> None:
        folder.mkdir()
        self.col = Collection(str(folder / "collection.anki2"))

    def export(
        self,
        repo: Path,
        out: Path,
        date: int,
        change: Change,
        *,
        learned: bool = False,
        language: Language | None = None,
    ) -> Path:
        sync(create_store(repo))
        folder = repo / deck_folder(language)
        deck = json.loads((folder / "deck.json").read_text())
        change(deck)
        col = self.col
        deck_id = col.decks.id(deck["name"])
        assert deck_id is not None
        names = {}
        for m in deck["note_models"]:
            names[m["crowdanki_uuid"]] = m["name"]
            self._write_type(m)
        known = {col.get_note(i).guid: i for i in col.find_notes("")}
        guids = {n["guid"] for n in deck["notes"]}
        col.remove_notes([i for guid, i in known.items() if guid not in guids])
        for n in deck["notes"]:
            old = known.get(n["guid"])
            note_type = col.models.by_name(names[n["note_model_uuid"]])
            assert note_type is not None
            note = col.get_note(old) if old else col.new_note(note_type)
            note.guid, note.fields, note.tags = n["guid"], n["fields"], n["tags"]
            if old:
                col.update_note(note)
            else:
                col.add_note(note, deck_id)
        for name in deck["media_files"]:
            col.media.add_file(str(folder / "media" / name))
        assert col.db is not None
        col.db.execute("update notes set mod = ?", date)
        if learned:
            col.db.execute("update cards set type = 2, queue = 2, ivl = 9, due = 9")
        col.export_anki_package(
            out_path=str(out),
            limit=DeckIdLimit(deck_id),
            options=ExportAnkiPackageOptions(
                with_media=True, with_scheduling=learned, legacy=True
            ),
        )
        return out

    def _write_type(self, model: dict[str, Any]) -> None:
        models = self.col.models
        found = models.by_name(model["name"])
        note_type = found or models.new(model["name"])
        old = {f["name"]: f for f in note_type["flds"]}
        names = [f["name"] for f in model["flds"]]
        note_type["flds"] = [old.get(n) or models.new_field(n) for n in names]
        cards = {t["name"]: t for t in note_type["tmpls"]}
        note_type["tmpls"] = [
            {
                **(cards.get(t["name"]) or models.new_template(t["name"])),
                "qfmt": t["qfmt"],
                "afmt": t["afmt"],
            }
            for t in model["tmpls"]
        ]
        note_type["type"] = model["type"]
        if found:
            models.update_dict(note_type)
        else:
            models.add_dict(note_type)


def as_it_is(deck: dict[str, Any]) -> None:
    pass


def without_ids(deck: dict[str, Any]) -> None:
    for model in deck["note_models"]:
        model["flds"].pop()
        for card in model["tmpls"]:
            card["afmt"] = card["afmt"].replace("{{ID}}", "")
    for note in deck["notes"]:
        note["fields"].pop()


def without_notes(deck: dict[str, Any]) -> None:
    deck["name"] = "Empty"
    deck["notes"] = []


def write_source(repo: Path, ds: Dataset) -> None:
    data = repo / "src" / "data"
    for folder in ("notes", "translations"):
        shutil.rmtree(data / folder)
    for name, content in encode(ds).items():
        (data / name).parent.mkdir(parents=True, exist_ok=True)
        (data / name).write_bytes(content)


OLD_NOTES = (
    person("p1", "Test Person A", picture="a.jpg"),
    event("e1", "Test Event A"),
)
NEW_NOTES = (
    person("p1", "Test Person A", picture="a.jpg", known_for="better text"),
    event("e1", "Test Event A"),
    event("e2", "Test Event B"),
)


class Case:
    def __init__(self, tmp_path: Path) -> None:
        self.tmp_path = tmp_path
        self.repo = small_repo(tmp_path / "repo", dataset(*OLD_NOTES))
        (self.repo / "src" / "media" / "a.jpg").write_bytes(b"jpg")
        self.profile = Profile(tmp_path / "profile")
        self.profiles = [self.profile]

    def old(self, change: Change = as_it_is) -> Path:
        out = self.profile.export(
            self.repo, self.tmp_path / "old.apkg", OLD_DATE, change
        )
        write_source(self.repo, dataset(*NEW_NOTES))
        return out

    def new(self, change: Change = as_it_is, *, learned: bool = False) -> Path:
        out = self.tmp_path / "new.apkg"
        return self.profile.export(self.repo, out, NEW_DATE, change, learned=learned)

    def other_profile(self) -> None:
        self.profile = Profile(self.tmp_path / "other")
        self.profiles.append(self.profile)

    def check(self, *files: Path | str) -> tuple[int, str]:
        command = [sys.executable, "-m", "tools.check_apkg", *map(str, files)]
        env = {"PYTHONPATH": str(ROOT)}
        done = subprocess.run(
            command,
            cwd=self.repo,
            env=env,
            stdout=subprocess.PIPE,
            stderr=subprocess.STDOUT,
            text=True,
            check=False,
        )
        return done.returncode, done.stdout


@pytest.fixture
def case(tmp_path: Path) -> Any:
    case = Case(tmp_path)
    yield case
    for profile in case.profiles:
        profile.col.close()


def test_a_release_with_the_same_note_types_needs_no_steps(case: Case) -> None:
    old = case.old()
    code, out = case.check(case.new(), old)
    assert code == 0, out
    assert "New user: OK, 3 notes" in out
    assert "Normal import: updates all" in out
    assert "Then a normal import of the next release: OK" in out


def test_new_fields_need_the_upgrade_steps(case: Case) -> None:
    old = case.old(without_ids)
    code, out = case.check(case.new(), old)
    assert code == 0, out
    assert "Normal import: does not update all\n    Not equal to the source (3)" in out
    assert "Upgrade steps: OK" in out
    assert "Then a normal import of the next release: OK" in out


def test_a_release_from_another_profile_fails(case: Case) -> None:
    old = case.old()
    case.other_profile()
    code, out = case.check(case.new(), old)
    assert code == 1, out
    assert "New user: OK" in out
    assert "Upgrade steps: FAILED" in out


def test_a_file_that_is_older_than_the_source_fails(case: Case) -> None:
    old = case.old()
    new = case.new()
    write_source(case.repo, dataset(*NEW_NOTES, person("p9", "Test Person Z")))
    code, out = case.check(new, old)
    assert code == 1, out
    assert "Missing notes (1): Test Person Z" in out


def test_a_deleted_note_is_named(case: Case) -> None:
    old = case.old()
    write_source(case.repo, dataset(*NEW_NOTES[1:]))
    (case.repo / "src" / "media" / "a.jpg").unlink()
    _, out = case.check(case.new(), old)
    assert "Deleted notes, name them in the release notes (1): Test Person A" in out


def test_the_schedule_of_the_maintainer_must_not_be_in_the_file(case: Case) -> None:
    old = case.old()
    code, out = case.check(case.new(learned=True), old)
    assert code == 1, out
    assert "cards have a schedule" in out


def test_a_missing_picture_fails(case: Case) -> None:
    old = case.old()
    new = case.new()
    (case.repo / "src" / "media" / "b.jpg").write_bytes(b"jpg")
    code, out = case.check(new, old)
    assert code == 1, out
    assert "Missing pictures (1): b.jpg" in out


def test_a_file_without_notes_fails(case: Case) -> None:
    old = case.old()
    new = case.new(without_notes)
    code, out = case.check(new, old)
    assert code == 1, out
    assert "Missing notes (3)" in out
    assert "Traceback" not in out


def test_a_missing_file_is_named(case: Case) -> None:
    code, out = case.check("no.apkg", "old.apkg")
    assert code == 1
    assert "No such file: no.apkg, old.apkg" in out
