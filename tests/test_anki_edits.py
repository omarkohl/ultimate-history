import json
import shutil
import subprocess
from collections.abc import Callable
from pathlib import Path
from typing import Any

import pytest

from tests.factories import dataset, event, make_repo, note_file, person
from uh.app import create_store
from uh.cli import anki_edits_command, release_files_command
from uh.crowdanki import DECK_FOLDER
from uh.model import Dataset, Relation
from uh.store import Store
from uh.sync import sync

ROOT = Path(__file__).resolve().parent.parent
VERSION = "9.8.7"
Edit = Callable[[dict[str, Any]], None]


class Export:
    """A repo with a release, and a CrowdAnki export of that release in `build/`."""

    def __init__(self, tmp_path: Path, ds: Dataset | None = None) -> None:
        self.repo = make_repo(tmp_path, ds)
        for folder in ("headers", "note_models", "languages"):
            shutil.copytree(ROOT / "src" / folder, self.repo / "src" / folder)
        description = self.repo / "src" / "headers" / "description.html"
        description.write_text(f"A deck\n<b>Version: </b>{VERSION}\n")
        sync(self.store())
        self.deck = self.repo / DECK_FOLDER / "deck.json"
        identity = ["-c", "user.name=t", "-c", "user.email=t@localhost"]
        for args in (
            ["init", "--quiet"],
            ["add", "build"],
            [*identity, "commit", "--quiet", "--no-gpg-sign", "-m", "release"],
            ["tag", "--no-sign", f"v{VERSION}"],
        ):
            subprocess.run(["git", *args], cwd=self.repo, check=True)

    def store(self) -> Store:
        return create_store(self.repo)

    def change(self, edit: Edit) -> None:
        deck = json.loads(self.deck.read_text())
        edit(deck)
        self.deck.write_text(json.dumps(deck))

    def set(self, guid: str, **values: str) -> None:
        def edit(deck: dict[str, Any]) -> None:
            note = next(n for n in deck["notes"] if n["guid"] == guid)
            for field, value in values.items():
                note["fields"][position(deck, note, field)] = value

        self.change(edit)

    def run(self, *args: str) -> int:
        return anki_edits_command([*args], self.store())


def position(deck: dict[str, Any], note: dict[str, Any], field: str) -> int:
    model = next(
        m for m in deck["note_models"] if m["crowdanki_uuid"] == note["note_model_uuid"]
    )
    names = [f["name"].lower().replace(" ", "_") for f in model["flds"]]
    return names.index(field)


@pytest.fixture
def export(tmp_path: Path) -> Export:
    return Export(tmp_path)


def test_an_export_without_an_edit_has_no_edits(
    export: Export, capsys: pytest.CaptureFixture[str]
) -> None:
    def use_it(deck: dict[str, Any]) -> None:
        deck["notes"].reverse()
        deck["crowdanki_uuid"] = "another"
        for note in deck["notes"]:
            note["tags"] += ["leech", "marked"]

    export.change(use_it)
    export.set("p1", personal_notes="mine", personal_related_person_1="My friend")

    assert export.run() == 0

    assert capsys.readouterr().out == "No edits.\n"


def test_the_real_edits_are_listed_and_nothing_is_written(
    export: Export, capsys: pytest.CaptureFixture[str]
) -> None:
    export.set("p1", known_for="corrected&nbsp;fact ", date_of_death="1851")
    before = export.store().read_files()

    assert export.run() == 0

    out = capsys.readouterr().out
    assert "1. Test Person A, known_for" in out
    assert "- known Test Person A" in out
    assert "+ corrected fact" in out
    assert "2. Test Person A, date_end" in out
    assert export.store().read_files() == before


def test_only_the_chosen_edits_are_applied(export: Export) -> None:
    export.set("p1", known_for="corrected", date_of_death="1851", notes="more")

    assert export.run("--apply", "1,3") == 0

    note = export.store().dataset.note("p1")
    assert note is not None
    assert (note.known_for, note.date_end, note.notes) == ("corrected", "1850", "more")


def test_edits_of_relations(tmp_path: Path) -> None:
    export = Export(
        tmp_path,
        dataset(
            person("p1", "Test Person A"),
            person("p2", "Test Person B"),
            person("p3", "Test Person C"),
            event("e1", "Test Event A"),
            relations=(
                Relation("p1", "p2", "friend", important=True),
                Relation("p1", "p3", "rival", important=True),
            ),
        ),
    )
    export.set(
        "p1",
        related_person_1="Test Person C (1800–1850): enemy",
        related_person_2="",
        related_event_1="Test Event A (1810): was there",
    )

    assert export.run("--apply", "all") == 0

    found = {r.target: r for r in export.store().dataset.outgoing("p1")}
    assert found == {
        "p2": Relation("p1", "p2", "friend", important=False),
        "p3": Relation("p1", "p3", "enemy", important=True),
        "e1": Relation("p1", "e1", "was there", important=True),
    }


def test_a_new_note_keeps_its_guid_and_its_relations(export: Export) -> None:
    def add(deck: dict[str, Any]) -> None:
        old = next(n for n in deck["notes"] if n["guid"] == "p2")
        new = json.loads(json.dumps(old))
        new["guid"] = "new"
        new["fields"][position(deck, new, "name")] = "Test Person N"
        new["fields"][position(deck, new, "known_for")] = "new here"
        cell = "Test Person A (1800–1850): teacher"
        new["fields"][position(deck, new, "related_person_1")] = cell
        deck["notes"].append(new)

    export.change(add)

    assert export.run("--apply", "all") == 0

    ds = export.store().dataset
    note = ds.note("new")
    assert note is not None
    assert (note.name, note.known_for) == ("Test Person N", "new here")
    assert ds.outgoing("new") == (Relation("new", "p1", "teacher", important=True),)


def test_tags_are_added_and_removed(export: Export) -> None:
    def edit(deck: dict[str, Any]) -> None:
        note = next(n for n in deck["notes"] if n["guid"] == "p1")
        note["tags"] = ["UH::Period::19th_Century", "UH::Region::Asia", "leech"]

    export.change(edit)

    assert export.run("--apply", "all") == 0

    note = export.store().dataset.note("p1")
    assert note is not None
    assert set(note.tags) == {"UH::Period::19th_Century", "UH::Region::Asia"}


def test_what_a_person_must_decide_is_listed_but_never_applied(
    export: Export, capsys: pytest.CaptureFixture[str]
) -> None:
    export.set("p1", known_for="changed in Anki", picture='<img src="new.jpg">')
    export.set("p2", related_person_1="Nobody (1700): unknown")
    export.change(
        lambda deck: deck.update(notes=[n for n in deck["notes"] if n["guid"] != "q1"])
    )
    data = note_file(export.repo, "p1")
    data.write_text(data.read_text().replace("known Test Person A", "changed in app"))
    before = export.store().dataset

    assert export.run("--apply", "all") == 0

    out = capsys.readouterr().out
    assert "changed in Anki" in out
    assert "changed in app" in out
    assert "new.jpg" in out
    assert "Nobody (1700): unknown" in out
    assert "Q?, deleted" in out
    assert export.store().dataset == before


def test_an_edit_that_is_in_the_data_already_is_not_listed(
    export: Export, capsys: pytest.CaptureFixture[str]
) -> None:
    export.set("p1", known_for="corrected")
    assert export.run("--apply", "all") == 0
    capsys.readouterr()

    assert export.run() == 0

    assert capsys.readouterr().out == "No edits.\n"


def test_a_refused_edit_writes_nothing_and_says_why(
    export: Export, capsys: pytest.CaptureFixture[str]
) -> None:
    export.set("p1", known_for="corrected", date_of_death="soon")
    before = export.store().dataset

    assert export.run("--apply", "all") == 1

    assert "invalid_date" in capsys.readouterr().out
    assert export.store().dataset == before


@pytest.mark.parametrize("choice", ["3", "0", "x"])
def test_a_wrong_choice_is_refused(export: Export, choice: str) -> None:
    export.set("p1", known_for="corrected")
    with pytest.raises(SystemExit):
        export.run("--apply", choice)


def test_the_release_can_be_a_file(
    export: Export, tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    release = shutil.copy(export.deck, tmp_path / "release.json")
    export.set("p1", known_for="corrected")
    export.change(lambda deck: deck.update(desc="no version"))
    assert export.run() == 1
    assert "--base" in capsys.readouterr().out

    assert export.run("--base", str(release)) == 0

    assert "+ corrected" in capsys.readouterr().out


def test_a_release_that_is_not_in_git_is_downloaded_once(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    export = Export(tmp_path)
    release_files_command(export.store())
    published = (export.repo / "build" / "Ultimate_History_CrowdAnki.zip").read_bytes()
    subprocess.run(["git", "tag", "-d", f"v{VERSION}"], cwd=export.repo, check=True)
    export.set("p1", known_for="corrected")
    asked = []

    def download(url: str) -> bytes:
        asked.append(url)
        return published

    for _ in range(2):
        assert anki_edits_command([], export.store(), download) == 0
        assert "+ corrected" in capsys.readouterr().out
    (url,) = asked
    assert url.endswith(f"/download/v{VERSION}/Ultimate_History_CrowdAnki.zip")


def test_a_release_that_nobody_published_is_refused(
    export: Export, capsys: pytest.CaptureFixture[str]
) -> None:
    subprocess.run(["git", "tag", "-d", f"v{VERSION}"], cwd=export.repo, check=True)

    def download(url: str) -> bytes:
        raise OSError("HTTP Error 404: Not Found")

    assert anki_edits_command([], export.store(), download) == 1
    assert "--base" in capsys.readouterr().out
