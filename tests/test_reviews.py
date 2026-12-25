import os
import sqlite3
from contextlib import closing
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient

from tests.factories import make_repo
from tests.test_drafts import PNG, changes, edit, new_person, picture_of, upload
from tests.test_hosted import (
    P1,
    URL,
    codes,
    git,
    hosting,
    login,
    publisher,
    remote,
)
from uh import drafts as drafts_module
from uh.api import build_api
from uh.app import create_store
from uh.drafts import Drafts
from uh.publish import Publisher

__all__ = ["remote"]


class Site:
    """An editor and a guest, who can only suggest."""

    def __init__(
        self, repo: Path, db: Path, publishing: Publisher | None = None, **over: Any
    ) -> None:
        store = create_store(repo)
        if publishing:
            publishing.attach(store)
        named = {"operator": "Test Operator", "contact": "mail@example.org", **over}
        app = build_api(
            store,
            8765,
            hosting=hosting(**named),
            publisher=publishing,
            drafts=Drafts(db, store),
        )
        self.db = db
        self.visitor, self.editor, self.guest = (
            TestClient(app, base_url=URL, follow_redirects=False) for _ in range(3)
        )
        login(self.editor)
        login(self.guest, "guest")

    def send(self, message: str = "") -> Any:
        return self.guest.post("/api/draft/send", json={"message": message})

    def reviews(self) -> list[dict[str, Any]]:
        found: list[dict[str, Any]] = self.editor.get("/api/reviews").json()
        return found

    def decide(self, *fields: str, comment: str = "", **over: Any) -> Any:
        (review,) = self.reviews()
        accept = [c["key"] for c in review["changes"] if c["field"] in fields]
        body = {"version": review["version"], "accept": accept, "comment": comment}
        path = f"/api/reviews/{review['person']}"
        return self.editor.post(path, json={**body, **over})


@pytest.fixture
def site(tmp_path: Path) -> Site:
    return Site(make_repo(tmp_path / "repo"), tmp_path / "f.sqlite")


def test_a_guest_can_suggest_but_not_publish(site: Site) -> None:
    session = site.guest.get("/api/session").json()
    assert (session["can_edit"], session["can_publish"]) == (True, False)
    session = site.editor.get("/api/session").json()
    assert (session["can_edit"], session["can_publish"]) == (True, True)
    edit(site.guest, notes="a guess")
    refused = [
        site.guest.post("/api/draft/publish", json={}),
        site.guest.get("/api/reviews"),
        site.guest.post("/api/reviews/2", json={}),
        site.guest.get("/api/feedback"),
        site.guest.get("/api/validate"),
    ]
    assert [codes(r) for r in refused] == [["not_an_editor"]] * len(refused)
    assert codes(site.visitor.post("/api/draft/send", json={})) == ["login_required"]


def test_without_a_privacy_notice_only_editors_have_drafts(tmp_path: Path) -> None:
    site = Site(make_repo(tmp_path), tmp_path / "f.sqlite", operator="")
    assert site.guest.get("/api/session").json()["can_edit"] is False
    assert codes(site.guest.patch(P1, json={})) == ["not_an_editor"]
    edit(site.editor, notes="fine")


def test_an_editor_accepts_some_fields_and_rejects_others(site: Site) -> None:
    edit(site.guest, notes="good", known_for="bad")
    assert site.reviews() == []
    assert site.send("two ideas").status_code == 204

    (review,) = site.reviews()
    assert (review["login"], review["message"]) == ("guest", "two ideas")
    assert {c["field"]: c["new"] for c in review["changes"]} == {
        "notes": "good",
        "known_for": "bad",
    }
    assert site.decide("notes", comment="no source").status_code == 200

    note = site.visitor.get(P1).json()
    assert (note["notes"], note["known_for"]) == ("good", "known Test Person A")
    assert site.reviews() == []
    draft = site.guest.get("/api/draft").json()
    assert (draft["changes"], draft["sent_at"]) == ([], None)
    assert draft["outcome"] == {
        "accepted": 1,
        "rejected": ["Test Person A: known for"],
        "comment": "no source",
    }
    site.guest.post("/api/draft/dismiss")
    assert site.guest.get("/api/draft").json()["outcome"] is None


def test_a_draft_in_review_does_not_change(site: Site) -> None:
    edit(site.guest, notes="one")
    site.send()
    version = site.guest.get(P1).json()["version"]
    body = {"version": version, "fields": {"notes": "two"}}
    key = {"keys": [changes(site.guest)[0]["key"]]}
    assert codes(site.guest.patch(P1, json=body)) == ["draft_sent"]
    assert codes(site.guest.post("/api/draft/discard", json=key)) == ["draft_sent"]
    assert codes(site.send()) == ["draft_sent"]

    assert site.guest.post("/api/draft/take-back").status_code == 204
    assert site.reviews() == []
    assert site.guest.patch(P1, json=body).status_code == 200


def test_a_decision_is_about_what_the_editor_saw(site: Site) -> None:
    edit(site.guest, notes="harmless")
    site.send()
    seen = site.reviews()[0]["version"]
    site.guest.post("/api/draft/take-back")
    edit(site.guest, notes="not harmless")
    site.send()
    assert codes(site.decide("notes", version=seen)) == ["version_conflict"]
    now = site.reviews()[0]["version"]
    edit(site.editor, notes="mine")
    site.editor.post("/api/draft/publish", json={})
    assert codes(site.decide("notes", version=now)) == ["version_conflict"]

    (change,) = site.reviews()[0]["changes"]
    assert change["conflict"] == "mine"
    assert site.decide("notes").status_code == 200
    assert site.visitor.get(P1).json()["notes"] == "not harmless"


def test_everything_can_be_rejected(site: Site) -> None:
    edit(site.guest, notes="spam")
    site.send()
    assert site.decide().status_code == 200
    assert site.visitor.get(P1).json()["notes"] == ""
    assert site.guest.get("/api/draft").json()["outcome"]["accepted"] == 0
    assert site.guest.get(P1).json()["notes"] == ""


def test_a_relation_needs_the_new_note_that_it_points_to(site: Site) -> None:
    new = new_person(site.guest)
    site.guest.put(f"{P1}/relations/{new}", json={"description": "why"})
    site.send()
    shown = {c["field"]: c for c in site.reviews()[0]["changes"]}
    assert shown["note"]["note_id"] is None
    assert shown["relation"]["target_title"] == "Test Person N"
    assert codes(site.decide("relation")) == ["needs_note"]
    assert site.decide("note", "relation").status_code == 200
    assert site.visitor.get(f"/api/notes/{new}").status_code == 200


def test_an_editor_sees_the_picture_before_it_is_public(site: Site) -> None:
    upload(site.guest, PNG + b"new")
    site.send()
    (change,) = site.reviews()[0]["changes"]
    assert site.editor.get(change["image"]).content == PNG + b"new"
    assert picture_of(site.visitor) is None
    site.decide("picture")
    assert picture_of(site.visitor) == PNG + b"new"


def test_an_empty_draft_or_a_conflict_is_not_sent(site: Site) -> None:
    assert codes(site.send()) == ["empty_draft"]
    edit(site.guest, notes="a")
    edit(site.editor, notes="b")
    site.editor.post("/api/draft/publish", json={})
    assert codes(site.send()) == ["draft_conflict"]


def test_the_contributor_is_the_author_of_the_commit(
    remote: Path, tmp_path: Path
) -> None:
    p = publisher(remote)
    p.prepare()
    site = Site(p.repo_dir, tmp_path / "f.sqlite", p)
    for message in ("a source for this", ""):
        edit(site.guest, notes=f"good {message}".strip())
        site.send(message)
        assert site.decide("notes").status_code == 200
    log = git(p.repo_dir, "log", "-2", "--format=%an|%B").split("\n")
    assert [line for line in log if line] == [
        "guest|data: edit Test Person A",
        "Reviewed-by: Test-Editor",
        "guest|data: a source for this",
        "Reviewed-by: Test-Editor",
    ]


def test_nothing_about_a_person_stays_when_the_draft_is_empty(site: Site) -> None:
    edit(site.editor, notes="x")
    site.editor.post("/api/draft/publish", json={})
    edit(site.guest, notes="y")
    site.guest.post(
        "/api/draft/discard", json={"keys": [changes(site.guest)[0]["key"]]}
    )
    with closing(sqlite3.connect(site.db)) as db:
        assert db.execute("SELECT count(*) FROM draft").fetchone() == (0,)


def test_a_guest_cannot_fill_the_disk(
    site: Site, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(drafts_module, "MAX_UPLOADS_BYTES", 1000)
    upload(site.guest, PNG)
    files = {"file": ("a.png", PNG + b"x" * 1000, "image/png")}
    assert codes(site.guest.post("/api/uploads", files=files)) == ["too_many"]
    assert site.editor.post("/api/uploads", files=files).status_code == 200

    monkeypatch.setattr(drafts_module, "MAX_DRAFT_CHARS", 500)
    version = site.guest.get(P1).json()["version"]
    body = {"version": version, "fields": {"notes": "x" * 600}}
    assert codes(site.guest.patch(P1, json=body)) == ["draft_too_large"]


def test_old_pictures_without_a_draft_go_at_a_start(tmp_path: Path) -> None:
    repo, db = make_repo(tmp_path / "repo"), tmp_path / "f.sqlite"
    site = Site(repo, db)
    upload(site.guest, PNG + b"used")
    files = {"file": ("a.png", PNG + b"unused", "image/png")}
    site.guest.post("/api/uploads", files=files)
    folder = repo / ".cache" / "uploads"
    for path in folder.iterdir():
        os.utime(path, (1, 1))
    Site(repo, db)
    assert [p.read_bytes() for p in folder.iterdir()] == [PNG + b"used"]


def test_an_unknown_review_is_an_error(site: Site) -> None:
    body = {"version": "x", "accept": [], "comment": ""}
    assert codes(site.editor.post("/api/reviews/99", json=body)) == ["version_conflict"]
