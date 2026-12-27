import json
import re
import shutil
from pathlib import Path
from typing import Any

import pytest

from tests.factories import dataset, event, note_file, period, person, qa
from tests.test_anki_edits import VERSION, Export
from tests.test_check_apkg import NEW_DATE, Case, Profile, as_it_is
from tests.test_sync import small_repo
from tests.test_translations import translated
from uh.app import create_store
from uh.crowdanki import deck_folder, deck_of
from uh.model import LANGUAGES, Dataset, Language, Relation, note_id
from uh.references import parse_reference
from uh.sync import sync

ROOT = Path(__file__).resolve().parent.parent
GERMAN = "Ultimate History (Deutsch)"


def source() -> Dataset:
    return dataset(
        translated(
            person("p1", "Test Person A", date_start="c. 18 June 1815", notes="More"),
            name="Testperson A",
            known_for="bekannt",
        ),
        translated(
            event("e1", "Test Event A", date_start="1,700,000 BCE"), name="Testereignis"
        ),
        period("z1", "Test Period", date_start="1700", date_end=""),
        qa("q1"),
        relations=(
            Relation("p1", "e1", "took part", True, translations={"de": "nahm teil"}),
            Relation("p1", "z1", "lived", True),
        ),
    )


def fields_of(deck: dict[str, Any], guid: str) -> dict[str, str]:
    note = next(n for n in deck["notes"] if n["guid"] == guid)
    model = next(
        m for m in deck["note_models"] if m["crowdanki_uuid"] == note["note_model_uuid"]
    )
    names = [f["name"] for f in model["flds"]]
    return dict(zip(names, note["fields"], strict=True))


def read(repo: Path, language: Language | None) -> dict[str, Any]:
    deck: dict[str, Any] = json.loads(
        (repo / deck_folder(language) / "deck.json").read_text()
    )
    return deck


def test_sync_writes_a_deck_for_each_language(tmp_path: Path) -> None:
    repo = small_repo(tmp_path, source())
    (repo / "src" / "media" / "x.jpg").write_bytes(b"x")
    sync(create_store(repo))
    deck = read(repo, "de")
    assert deck["name"] == GERMAN
    assert (repo / deck_folder("de") / "media" / "x.jpg").is_file()
    fields = fields_of(deck, "p1-de")
    assert fields["Name"] == "Testperson A"
    assert fields["Bekannt für"] == "bekannt"
    assert fields["Geburtsdatum"] == "ca. 18. Juni 1815"
    assert fields["Notizen"] == "More"
    assert fields["Bezug Ereignis 1"] == "Testereignis (1.700.000 v. Chr.): nahm teil"
    assert fields["Bezug Epoche 1"] == "Test Period (1700–heute): lived"
    (note,) = (n for n in deck["notes"] if n["guid"] == "p1-de")
    assert note["tags"] == ["UH::Region::Europa", "UH::Zeit::19._Jahrhundert"]


def test_the_decks_share_no_id(tmp_path: Path) -> None:
    repo = small_repo(tmp_path, source())
    store = create_store(repo)
    decks = [deck_of(store, k) for k in (None, *LANGUAGES)]
    for ids in (
        [d["crowdanki_uuid"] for d in decks],
        [d["deck_config_uuid"] for d in decks],
        [d["name"] for d in decks],
        [m["crowdanki_uuid"] for d in decks for m in d["note_models"]],
        [m["name"] for d in decks for m in d["note_models"]],
        [n["guid"] for d in decks for n in d["notes"]],
    ):
        assert len(set(ids)) == len(ids)


@pytest.mark.parametrize("language", LANGUAGES)
def test_the_real_deck_is_complete_in_each_language(language: Language) -> None:
    """Fails for a tag, a field, a card or a text of a card without a translation."""
    store = create_store(ROOT)
    english, deck = deck_of(store), deck_of(store, language)
    assert len(deck["notes"]) == len(english["notes"])
    for ours, theirs in zip(english["note_models"], deck["note_models"], strict=True):
        names = [f["name"] for f in theirs["flds"]]
        assert len(set(names)) == len(ours["flds"])
        for card in theirs["tmpls"]:
            used = re.findall(r"\{\{[#^/]?(?:cloze:)?(.*?)\}\}", card["qfmt"])
            used += re.findall(r"\{\{[#^/]?(?:cloze:)?(.*?)\}\}", card["afmt"])
            assert set(used) <= {*names, "Tags"}
            assert "Related" not in card["qfmt"] + card["afmt"]


@pytest.mark.parametrize("language", LANGUAGES)
def test_each_real_relation_can_be_read_back(language: Language) -> None:
    store = create_store(ROOT)
    deck = deck_of(store, language)
    names = {f for n in deck["notes"] for f in n["fields"][:1]}
    for model in deck["note_models"]:
        for note in deck["notes"]:
            if note["note_model_uuid"] != model["crowdanki_uuid"]:
                continue
            for field, value in zip(model["flds"], note["fields"], strict=True):
                if value and re.match("Bezug|Relación", field["name"]):
                    assert parse_reference(value).name in names


@pytest.fixture
def export(tmp_path: Path) -> Export:
    made = Export(tmp_path, source())
    made.deck = made.repo / deck_folder("de") / "deck.json"
    return made


def run(export: Export, *args: str) -> int:
    return export.run(str(export.deck), *args)


def stored(export: Export, guid: str, language: Language | None = None) -> Any:
    return json.loads(note_file(export.repo, guid, language).read_text())


def test_edits_in_a_translated_deck_become_translations(
    export: Export, capsys: pytest.CaptureFixture[str]
) -> None:
    assert run(export) == 0
    assert "No edits." in capsys.readouterr().out
    export.set(
        "p1-de",
        bekannt_für="besser",
        geburtsdatum="1816",
        bezug_ereignis_1="Testereignis (1.700.000 v. Chr.): war dabei",
    )
    assert run(export, "--apply", "all") == 0
    note, german = stored(export, "p1"), stored(export, "p1", "de")
    assert note["known_for"] == "known Test Person A"
    assert note["date_start"] == "1816"
    assert german["known_for"] == "besser"
    assert "took part" in [r["description"] for r in note["relations"]]
    assert german["relations"] == {note_id("e1"): "war dabei"}


def test_tags_of_a_translated_deck_are_stored_in_english(export: Export) -> None:
    def tag(deck: dict[str, Any]) -> None:
        note = next(n for n in deck["notes"] if n["guid"] == "p1-de")
        note["tags"] = [*note["tags"], "UH::Region::Asien", "leech"]

    export.change(tag)
    assert run(export, "--apply", "all") == 0
    assert "UH::Region::Asia" in stored(export, "p1")["tags"]


def test_new_things_in_a_translated_deck_need_no_english_text(
    export: Export,
) -> None:
    def add(deck: dict[str, Any]) -> None:
        old = next(n for n in deck["notes"] if n["guid"] == "p1-de")
        fields = ["Neue Person", "neu", *old["fields"][2:]]
        deck["notes"].append({**old, "guid": "new", "fields": fields})

    export.change(add)
    export.set("p1-de", bezug_person_1="Neue Person (1815–1850): kennt sich")
    assert run(export, "--apply", "all") == 0
    notes = create_store(export.repo).dataset.notes
    made = next(n for n in notes if n.translations["de"].guid == "new")
    assert (made.name, made.guid != "new") == ("", True)
    assert made.translations["de"].texts["name"] == "Neue Person"
    assert note_id(made.guid) in stored(export, "p1", "de")["relations"]
    assert "" in [r.get("description", "") for r in stored(export, "p1")["relations"]]


def test_the_release_of_a_translated_deck_has_its_version(export: Export) -> None:
    assert f"<b>Version: </b>{VERSION}" in json.loads(export.deck.read_text())["desc"]


def test_check_apkg_tests_a_translated_deck_next_to_the_english_one(
    tmp_path: Path,
) -> None:
    case = Case(tmp_path)
    english = case.old()
    other = Profile(tmp_path / "german")
    try:
        new = other.export(
            case.repo, tmp_path / "de.apkg", NEW_DATE, as_it_is, language="de"
        )
        code, out = case.check("--language", "de", "--beside", str(english), new)
        assert code == 0, out
        assert "New user: OK, 3 notes" in out
        assert "Next to old.apkg: OK" in out
        code, out = case.check("--language", "es", new)
        assert code == 1, out
        assert "Missing notes (3)" in out
    finally:
        for profile in (*case.profiles, other):
            profile.col.close()


def test_a_missing_translation_of_a_card_text_stops_the_export(tmp_path: Path) -> None:
    repo = small_repo(tmp_path, source())
    file = repo / "src" / "languages" / "de.yaml"
    file.write_text(file.read_text().replace('  "Notes:"', '  "Noten:"'))
    with pytest.raises(Exception, match="Notes:"):
        sync(create_store(repo))
    shutil.rmtree(repo / "build", ignore_errors=True)
