import sqlite3
from contextlib import closing
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient

from tests.factories import make_repo
from tests.test_hosted import ENV, URL, client_for, codes, hosting, login
from uh import feedback
from uh.api import build_api
from uh.app import create_store, hosted_config
from uh.drafts import Drafts
from uh.feedback import Feedback
from uh.model import note_id

HOUR = 3600
DAY = 24 * HOUR


class Clock:
    now = 1_800_000_000.0

    def __call__(self) -> float:
        return self.now


class Site:
    sent = 0

    def __init__(self, tmp_path: Path) -> None:
        self.db = tmp_path / "feedback.sqlite"
        self.clock = Clock()
        self.repo = make_repo(tmp_path)
        self.start()

    def start(self) -> None:
        store = create_store(self.repo)
        app = build_api(
            store,
            8765,
            drafts=Drafts(self.db, store),
            hosting=hosting(operator="Test Operator", contact="mail@example.org"),
            feedback=Feedback(self.db, self.clock),
        )
        self.visitor, self.editor = (
            TestClient(app, base_url=URL, follow_redirects=False) for _ in range(2)
        )
        login(self.editor)

    def send(self, text: str = "a mistake", ip: str = "", **more: str) -> Any:
        """Without `ip`, each message comes from another address."""
        self.sent += 1
        return self.visitor.post(
            "/api/feedback",
            json={"text": text, **more},
            headers={"X-Forwarded-For": ip or f"198.18.0.{self.sent}"},
        )

    def close(self, *ids: int) -> Any:
        return self.editor.post("/api/feedback/delete", json={"ids": ids})

    def texts(self) -> list[str]:
        return [i["text"] for i in self.editor.get("/api/feedback").json()]


@pytest.fixture
def site(tmp_path: Path) -> Site:
    return Site(tmp_path)


def test_a_visitor_sends_feedback_and_an_editor_closes_it(site: Site) -> None:
    assert site.send(" wrong year ", note_id=note_id("p1")).status_code == 204
    assert site.send("nice site").status_code == 204
    site.start()

    first, second = site.editor.get("/api/feedback").json()

    assert (first["text"], first["note_title"]) == ("wrong year", "Test Person A")
    assert first["note_id"] == note_id("p1")
    assert first["at"] == "2027-01-15T08:00:00+00:00"
    assert (second["note_id"], second["note_title"]) == (None, "")
    for _ in range(2):
        assert site.close(first["id"]).status_code == 204
    assert site.texts() == ["nice site"]


def test_feedback_on_a_note_that_is_gone_stays(site: Site) -> None:
    site.send("about it", note_id=note_id("q1"))
    version = site.editor.get(f"/api/notes/{note_id('q1')}").json()["version"]
    path = f"/api/notes/{note_id('q1')}?version={version}"
    assert site.editor.delete(path).status_code == 200
    assert site.editor.post("/api/draft/publish", json={}).status_code == 200
    (item,) = site.editor.get("/api/feedback").json()
    assert (item["text"], item["note_id"], item["note_title"]) == ("about it", None, "")


def test_only_editors_read_and_close_feedback(site: Site) -> None:
    site.send()
    assert codes(site.visitor.get("/api/feedback")) == ["login_required"]
    body = {"ids": [1]}
    closed = site.visitor.post("/api/feedback/delete", json=body)
    assert codes(closed) == ["login_required"]
    login(site.visitor, "guest")
    closed = site.visitor.post("/api/feedback/delete", json=body)
    assert codes(closed) == ["not_an_editor"]
    assert codes(site.visitor.get("/api/feedback")) == ["not_an_editor"]
    assert site.send("from a guest").status_code == 204


def test_another_site_cannot_send_feedback(site: Site) -> None:
    answer = site.visitor.post(
        "/api/feedback", json={"text": "x"}, headers={"Origin": "https://evil.example"}
    )
    assert codes(answer) == ["forbidden_origin"]


@pytest.mark.parametrize(
    ("text", "status"), [("", 422), (" \n ", 422), ("x" * 2000, 204), ("x" * 2001, 422)]
)
def test_the_size_of_a_message_is_limited(site: Site, text: str, status: int) -> None:
    assert site.send(text).status_code == status


def test_an_unknown_note_is_refused(site: Site) -> None:
    assert codes(site.send(note_id=note_id("nope"))) == ["not_found"]


def test_one_address_can_send_a_message_every_ten_seconds(site: Site) -> None:
    assert site.send(ip="203.0.113.1").status_code == 204
    refused = site.send(ip="203.0.113.1")
    assert (refused.status_code, codes(refused)) == (429, ["too_soon"])
    assert site.send(ip="203.0.113.2").status_code == 204
    # The proxy adds the real address at the end; the client can write the rest.
    assert site.send(ip="198.51.100.9, 203.0.113.1").status_code == 429
    site.clock.now += 10
    assert site.send(ip="203.0.113.1").status_code == 204


def test_all_addresses_of_one_ipv6_network_count_as_one(site: Site) -> None:
    assert site.send(ip="2001:db8:1:2::1").status_code == 204
    assert site.send(ip="2001:db8:1:2:ffff::1").status_code == 429
    assert site.send(ip="2001:db8:1:3::1").status_code == 204


def test_a_full_inbox_takes_messages_again_after_a_deletion(
    site: Site, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(feedback, "MAX_MESSAGES", 2)
    for i in range(2):
        assert site.send(ip=f"203.0.113.{i}").status_code == 204
    refused = site.send(ip="203.0.113.9")
    assert (refused.status_code, codes(refused)) == (429, ["inbox_full"])
    oldest = site.editor.get("/api/feedback").json()[0]["id"]
    site.close(oldest)
    # The refused message does not count, so nobody has to wait for nothing.
    assert site.send(ip="203.0.113.9").status_code == 204


def test_an_editor_deletes_many_messages_at_once(site: Site) -> None:
    for i in range(4):
        site.send(f"text {i}", ip=f"203.0.113.{i}")
    ids = [m["id"] for m in site.editor.get("/api/feedback").json()]
    assert site.close(*ids[1:3], 999).status_code == 204
    assert site.texts() == ["text 0", "text 3"]


def test_old_feedback_is_deleted_after_a_year(site: Site) -> None:
    site.send("old")
    site.clock.now += 300 * DAY
    site.send("newer")
    assert site.texts() == ["old", "newer"]
    site.clock.now += 66 * DAY
    assert site.texts() == ["newer"]


def test_the_address_is_not_in_the_database(site: Site) -> None:
    site.send(ip="203.0.113.77")
    assert b"203.0.113" not in site.db.read_bytes()
    with closing(sqlite3.connect(site.db)) as db:
        columns = [row[1] for row in db.execute("PRAGMA table_info(feedback)")]
    assert columns == ["id", "at", "note", "text", "field", "contact", "mailed"]


def test_feedback_can_name_a_field_and_a_contact(site: Site) -> None:
    about = {"note_id": note_id("p1"), "field": "known_for"}
    assert site.send(**about, contact=" ann@example.org ").status_code == 204
    assert site.send().status_code == 204

    first, second = site.editor.get("/api/feedback").json()

    assert (first["field"], first["contact"]) == ("known_for", "ann@example.org")
    assert (second["field"], second["contact"]) == (None, "")


@pytest.mark.parametrize("field", ["picture", "tags", "relations", "date_start"])
def test_feedback_can_be_about_each_part_of_a_note(site: Site, field: str) -> None:
    assert site.send(note_id=note_id("p1"), field=field).status_code == 204


def test_feedback_about_an_unknown_field_is_refused(site: Site) -> None:
    for about in (
        {"note_id": note_id("p1"), "field": "answer"},
        {"note_id": note_id("q1"), "field": "picture"},
        {"field": "notes"},
    ):
        assert codes(site.send(**about)) == ["unknown_field"], about


def test_the_size_of_a_contact_is_limited(site: Site) -> None:
    assert site.send(contact="x" * 200).status_code == 204
    assert site.send(contact="x" * 201).status_code == 422


def test_messages_from_before_the_contact_stay(site: Site) -> None:
    with closing(sqlite3.connect(site.db)) as db, db:
        db.execute("DROP TABLE feedback")
        db.execute(
            "CREATE TABLE feedback (id INTEGER PRIMARY KEY AUTOINCREMENT,"
            " at TEXT NOT NULL, note TEXT NOT NULL, text TEXT NOT NULL)"
        )
        db.execute(
            "INSERT INTO feedback (at, note, text)"
            " VALUES ('2027-01-15T08:00:00+00:00', '', 'an old one')"
        )
    site.start()
    site.send("a new one", contact="ann@example.org")
    old, new = site.editor.get("/api/feedback").json()
    assert (old["text"], old["contact"], old["field"]) == ("an old one", "", None)
    assert new["contact"] == "ann@example.org"


def test_the_page_knows_whom_the_privacy_notice_names(site: Site) -> None:
    privacy = site.visitor.get("/api/session").json()["privacy"]
    assert privacy == {
        "operator": "Test Operator",
        "contact": "mail@example.org",
        "mail": False,
    }


def test_without_a_privacy_notice_there_is_no_feedback(tmp_path: Path) -> None:
    client = client_for(make_repo(tmp_path))
    assert client.get("/api/session").json()["privacy"] is None
    assert codes(client.post("/api/feedback", json={"text": "x"})) == ["not_found"]


def test_feedback_needs_the_name_and_the_contact(tmp_path: Path) -> None:
    clone = {**ENV, "UH_CLONE_DIR": str(tmp_path / "repo")}
    assert hosted_config(clone).hosting.operator == ""
    named = {**clone, "UH_PRIVACY_NAME": "Test Operator"}
    with pytest.raises(SystemExit, match="UH_PRIVACY_CONTACT"):
        hosted_config(named)
    config = hosted_config({**named, "UH_PRIVACY_CONTACT": "mail@example.org"})
    assert config.database == tmp_path / "feedback.sqlite"
    assert config.hosting.contact == "mail@example.org"
