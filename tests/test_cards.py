import shutil
from dataclasses import replace
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient

from tests.factories import cloze, dataset, event, make_repo, period, person, qa
from uh.app import create_app
from uh.model import Dataset, Relation, note_id

PORT = 8765
MODELS = Path(__file__).resolve().parent.parent / "src" / "note_models"


def client_for(tmp_path: Path, ds: Dataset) -> TestClient:
    repo = make_repo(tmp_path, ds)
    shutil.copytree(MODELS, repo / "src" / "note_models")
    app = create_app(repo, PORT, ui=False)
    return TestClient(app, base_url=f"http://127.0.0.1:{PORT}")


def cards_of(client: TestClient, guid: str) -> list[dict[str, Any]]:
    response = client.get(f"/api/notes/{note_id(guid)}/cards")
    assert response.status_code == 200, response.text
    cards: list[dict[str, Any]] = response.json()["cards"]
    return cards


def names(cards: list[dict[str, Any]]) -> list[str]:
    return [c["name"] for c in cards]


def test_a_note_has_only_the_cards_that_anki_makes(tmp_path: Path) -> None:
    client = client_for(
        tmp_path,
        dataset(
            person("p1", "Test Person A"),
            person("p2", "Test Person B", picture="b c.jpg"),
            relations=(Relation("p2", "p1", "friend", True),),
        ),
    )
    basic = ["Known For to Name", "Name to Dates", "Name to Known For"]
    assert names(cards_of(client, "p1")) == basic
    assert names(cards_of(client, "p2")) == [
        "Picture to Name",
        *basic,
        "Name to Related Person",
    ]


def test_the_question_hides_what_the_answer_shows(tmp_path: Path) -> None:
    client = client_for(
        tmp_path, dataset(person("p1", "Test Person A", picture="b c.jpg"))
    )
    card = cards_of(client, "p1")[0]
    assert "Test Person A" not in card["question"]
    assert "Test Person A" in card["answer"]
    assert '<img src="/media/b%20c.jpg">' in card["question"]
    assert "UH::Period::19th_Century UH::Region::Europe" in card["answer"]


def test_an_empty_end_date_shows_the_other_part_of_the_template(
    tmp_path: Path,
) -> None:
    client = client_for(
        tmp_path,
        dataset(period("t1", "Test Period A", date_end=""), period("t2", "Test B")),
    )
    open_end, closed = (
        next(c for c in cards_of(client, g) if c["name"] == "Name to Dates")
        for g in ("t1", "t2")
    )
    assert "today" in open_end["answer"]
    assert "today" not in closed["answer"]


def test_a_cloze_has_one_card_for_each_number(tmp_path: Path) -> None:
    text = "{{c2::Rome::city}} and {{c1::Bonn}}, {{c1::Oslo}}"
    client = client_for(tmp_path, dataset(cloze("c1", text)))
    first, second = cards_of(client, "c1")
    assert (first["name"], second["name"]) == ("Cloze 1", "Cloze 2")
    assert "Bonn" not in first["question"]
    assert "Oslo" not in first["question"]
    assert "Rome" in first["question"]
    assert '<span class="cloze">Bonn</span>' in first["answer"]
    assert '<span class="cloze">[city]</span>' in second["question"]


@pytest.mark.parametrize("guid", ["p1", "e1", "q1", "c1", "t1"])
def test_all_templates_are_filled_in_and_the_answer_links_to_the_app(
    tmp_path: Path, guid: str
) -> None:
    others = [person("p2", "B"), event("e2", "B"), period("t2", "B")]
    sources = [
        person("p1", "A", picture="a.jpg"),
        event("e1", "A", picture="a.jpg"),
        qa("q1"),
        cloze("c1"),
        period("t1", "A", picture="a.jpg"),
    ]
    links = tuple(Relation(s.guid, o.guid, "x", True) for s in sources for o in others)
    client = client_for(tmp_path, dataset(*sources, *others, relations=links))
    cards = cards_of(client, guid)
    assert cards
    for card in cards:
        assert "{{" not in card["question"] + card["answer"]
        link = f'href="https://app.ultimatehistory.org/?lang=en#/note/{note_id(guid)}"'
        assert link in card["answer"]
        assert link not in card["question"]


def test_a_changed_template_shows_without_a_restart(tmp_path: Path) -> None:
    client = client_for(tmp_path, dataset(qa("q1")))
    cards_of(client, "q1")
    template = tmp_path / "src/note_models/qa/question_to_answer.html"
    template.write_text("New {{Question}}\n\n--\n\n{{Answer}}")
    (card,) = cards_of(client, "q1")
    assert (card["question"], card["answer"]) == ("New Q?", "A")


def test_a_template_can_link_to_the_note_in_the_app(tmp_path: Path) -> None:
    client = client_for(tmp_path, dataset(qa("q1")))
    template = tmp_path / "src/note_models/qa/question_to_answer.html"
    template.write_text("{{Question}}\n\n--\n\n#/note/{{ID}}")
    (card,) = cards_of(client, "q1")
    assert card["answer"] == f"#/note/{note_id('q1')}"


def test_a_template_that_is_not_understood_is_an_error(tmp_path: Path) -> None:
    client = client_for(tmp_path, dataset(qa("q1")))
    template = tmp_path / "src/note_models/qa/question_to_answer.html"
    for wrong in ("{{Qestion}}", "{{#Question}}x", "{{type:Question}}"):
        template.write_text(f"{wrong} {{{{Question}}}}\n\n--\n\n{{{{Answer}}}}")
        response = client.get(f"/api/notes/{note_id('q1')}/cards")
        assert response.status_code == 409
        assert response.json()["errors"][0]["code"] == "bad_template"


def test_an_unknown_note_has_no_cards(tmp_path: Path) -> None:
    client = client_for(tmp_path, dataset(qa("q1")))
    assert client.get(f"/api/notes/{note_id('nope')}/cards").status_code == 404


def test_the_cards_of_a_translated_deck(tmp_path: Path) -> None:
    german = {"name": "Testperson A", "known_for": "etwas"}
    note = person("p1", "Test Person A")
    translation = replace(note.translations["de"], texts=german)
    note = replace(note, translations={**note.translations, "de": translation})
    client = client_for(tmp_path, dataset(note, qa("q1")))
    shutil.copytree(MODELS.parent / "languages", tmp_path / "src" / "languages")

    url = f"/api/notes/{note_id('p1')}/cards"
    card = client.get(url, params={"language": "de"}).json()["cards"][-1]
    assert card["name"] == "Name → Bekannt für"
    assert "Testperson A" in card["question"]
    assert "Bekannt für:" in card["answer"]
    assert "UH::Region::Europa" in card["answer"]
    assert "?lang=de#" in card["answer"]
    assert client.get(url, params={"language": "xx"}).status_code == 422
    english = client.get(url).json()["cards"][-1]
    assert "?lang=en#" in english["answer"]

    tags = client.get("/api/snapshot").json()["tags"]
    names = {t["name"]: t["names"] for t in tags}
    assert names["UH::Region::Europe"]["de"] == "UH::Region::Europa"
