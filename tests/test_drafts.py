from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient

from tests.factories import PERIOD, REGION, make_repo, note_file
from tests.test_hosted import P1, URL, codes, hosting, login
from uh.api import build_api
from uh.app import create_store
from uh.drafts import Drafts
from uh.model import note_id

E1 = f"/api/notes/{note_id('e1')}"
PNG = b"\x89PNG\r\n\x1a\n"


class Site:
    """Two editors and a visitor; the database and the repo survive a restart."""

    def __init__(self, tmp_path: Path) -> None:
        self.repo = make_repo(tmp_path / "repo")
        self.db = tmp_path / "contributions.sqlite"
        self.start()

    def start(self) -> None:
        store = create_store(self.repo)
        app = build_api(
            store,
            8765,
            hosting=hosting(editors=frozenset({"test-editor", "guest"})),
            drafts=Drafts(self.db, store),
        )
        self.visitor, self.ann, self.bob = (
            TestClient(app, base_url=URL, follow_redirects=False) for _ in range(3)
        )
        login(self.ann)
        login(self.bob, "guest")

    def data(self) -> str:
        files = sorted((self.repo / "src" / "data").rglob("*.json"))
        return "".join(p.read_text() for p in files)


@pytest.fixture
def site(tmp_path: Path) -> Site:
    return Site(tmp_path)


def edit(client: TestClient, path: str = P1, **fields: str) -> None:
    version = client.get(path).json()["version"]
    response = client.patch(path, json={"version": version, "fields": fields})
    assert response.status_code == 200, response.text


def publish(client: TestClient, message: str = "") -> Any:
    return client.post("/api/draft/publish", json={"message": message})


def changes(client: TestClient) -> list[dict[str, Any]]:
    found: list[dict[str, Any]] = client.get("/api/draft").json()["changes"]
    return found


def upload(client: TestClient, content: bytes, path: str = P1) -> None:
    files = {"file": ("a.png", content, "image/png")}
    response = client.post(f"{path}/picture", files=files, data={"alt": "a face"})
    assert response.status_code == 200, response.text


def test_an_edit_is_visible_only_to_its_author_until_it_is_published(
    site: Site,
) -> None:
    before = site.data()
    edit(site.ann, notes="mine")

    assert site.ann.get(P1).json()["notes"] == "mine"
    assert "mine" in site.ann.get("/api/snapshot").text
    for other in (site.visitor, site.bob):
        assert other.get(P1).json()["notes"] == ""
        assert "mine" not in other.get("/api/snapshot").text
    assert site.data() == before

    assert publish(site.ann).status_code == 200
    assert site.visitor.get(P1).json()["notes"] == "mine"
    assert '"mine"' in site.data()
    assert changes(site.ann) == []


def test_a_draft_lists_what_changed_and_survives_a_restart(site: Site) -> None:
    edit(site.ann, notes="one")
    edit(site.ann, notes="two", known_for="better")
    site.start()
    listed = {c["field"]: c for c in changes(site.ann)}
    assert set(listed) == {"notes", "known_for"}
    assert (listed["notes"]["old"], listed["notes"]["new"]) == ("", "two")
    assert listed["notes"]["note_title"] == "Test Person A"
    assert listed["notes"]["conflict"] is None

    edit(site.ann, notes="")
    assert [c["field"] for c in changes(site.ann)] == ["known_for"]


def test_a_reader_sees_when_the_own_draft_or_the_published_notes_change(
    site: Site,
) -> None:
    def seen(client: TestClient) -> tuple[int, str]:
        response = client.get("/api/snapshot")
        return response.json()["revision"], response.headers["etag"]

    ann, bob = seen(site.ann), seen(site.bob)
    edit(site.ann, notes="mine")
    assert seen(site.ann)[0] > ann[0]
    assert seen(site.bob) == bob
    drafted = seen(site.ann)
    publish(site.ann)
    assert seen(site.ann)[0] > drafted[0]
    assert seen(site.bob)[0] > bob[0]


def test_two_people_can_change_different_fields_of_a_note(site: Site) -> None:
    edit(site.ann, notes="from ann")
    edit(site.bob, known_for="from bob")
    assert publish(site.bob).status_code == 200
    assert changes(site.ann)[0]["conflict"] is None
    assert publish(site.ann).status_code == 200
    note = site.visitor.get(P1).json()
    assert (note["notes"], note["known_for"]) == ("from ann", "from bob")


def test_the_same_field_is_a_conflict_that_a_person_decides(site: Site) -> None:
    edit(site.ann, notes="from ann")
    edit(site.bob, notes="from bob")
    publish(site.bob)

    (change,) = changes(site.ann)
    assert (change["new"], change["conflict"]) == ("from ann", "from bob")
    refused = publish(site.ann)
    assert (refused.status_code, codes(refused)) == (409, ["draft_conflict"])

    keep = {"keys": [change["key"]]}
    assert site.ann.post("/api/draft/keep", json=keep).status_code == 204
    assert publish(site.ann).status_code == 200
    assert site.visitor.get(P1).json()["notes"] == "from ann"


def test_a_change_can_be_discarded(site: Site) -> None:
    edit(site.ann, notes="wrong", known_for="right")
    key = next(c["key"] for c in changes(site.ann) if c["field"] == "notes")
    body = {"keys": [key]}
    assert site.ann.post("/api/draft/discard", json=body).status_code == 204
    note = site.ann.get(P1).json()
    assert (note["notes"], note["known_for"]) == ("", "right")


def test_the_same_edit_by_two_people_is_no_conflict(site: Site) -> None:
    edit(site.ann, notes="same")
    edit(site.bob, notes="same")
    publish(site.bob)
    assert changes(site.ann) == []


def new_person(client: TestClient) -> str:
    body = {
        "type": "person",
        "ref": "n",
        "fields": {"name": "Test Person N", "known_for": "n", "date_start": "1900"},
        "tags": [PERIOD, REGION],
    }
    created = client.post("/api/notes", json=body)
    assert created.status_code == 200, created.text
    return note_id(created.json()["created"]["n"])


def test_a_new_note_with_relations_is_published_as_a_whole(site: Site) -> None:
    new = new_person(site.ann)
    there = {"description": "why", "reverse_description": "back"}
    put = site.ann.put(f"{P1}/relations/{new}", json=there)
    assert put.status_code == 200, put.text
    edit(site.ann, f"/api/notes/{new}", notes="more")
    assert site.visitor.get(f"/api/notes/{new}").status_code == 404

    listed = changes(site.ann)
    assert [c["field"] for c in listed].count("note") == 1
    assert len(listed) == 3
    assert publish(site.ann).status_code == 200
    note = site.visitor.get(f"/api/notes/{new}").json()
    assert note["notes"] == "more"
    assert [r["description"] for r in note["outgoing"]] == ["back"]


def test_without_the_new_note_its_relations_go_too(site: Site) -> None:
    new = new_person(site.ann)
    site.ann.put(f"{P1}/relations/{new}", json={"description": "why"})
    key = next(c["key"] for c in changes(site.ann) if c["field"] == "note")
    site.ann.post("/api/draft/discard", json={"keys": [key]})
    assert changes(site.ann) == []


def test_a_deleted_note_stays_for_others_until_it_is_published(site: Site) -> None:
    version = site.ann.get(E1).json()["version"]
    gone = site.ann.delete(f"{E1}?version={version}&force=true")
    assert gone.status_code == 200, gone.text
    assert site.ann.get(E1).status_code == 404
    assert site.visitor.get(E1).status_code == 200
    edit(site.bob, E1, summary="still needed")
    publish(site.bob)
    assert codes(publish(site.ann)) == ["draft_conflict"]


def test_an_edit_of_a_note_that_was_deleted_can_only_be_discarded(site: Site) -> None:
    edit(site.ann, E1, summary="mine")
    version = site.bob.get(E1).json()["version"]
    site.bob.delete(f"{E1}?version={version}&force=true")
    publish(site.bob)
    (change,) = changes(site.ann)
    assert (change["can_keep"], change["note_id"]) == (False, None)
    assert codes(publish(site.ann)) == ["draft_conflict"]
    edit(site.ann, notes="another edit")
    assert len(changes(site.ann)) == 2
    site.ann.post("/api/draft/discard", json={"keys": [change["key"]]})
    assert publish(site.ann).status_code == 200


def picture_of(client: TestClient, path: str = P1) -> bytes | None:
    name = client.get(path).json()["picture"]
    return client.get(f"/media/{name}").content if name else None


def test_a_picture_is_private_until_it_is_published(site: Site) -> None:
    upload(site.ann, PNG + b"first")
    publish(site.ann)
    assert picture_of(site.visitor) == PNG + b"first"

    upload(site.ann, PNG + b"second")
    response = site.ann.get("/media/" + site.ann.get(P1).json()["picture"])
    assert response.content == PNG + b"second"
    assert "no-cache" in response.headers["cache-control"]
    assert picture_of(site.visitor) == PNG + b"first"
    (change,) = changes(site.ann)
    assert site.ann.get(change["image"]).content == PNG + b"second"
    assert codes(site.visitor.get(change["image"])) == ["login_required"]

    publish(site.ann)
    assert picture_of(site.visitor) == PNG + b"second"


def test_a_picture_follows_a_new_name_and_can_be_removed(site: Site) -> None:
    upload(site.ann, PNG)
    publish(site.ann)
    edit(site.ann, name="Other Name")
    assert picture_of(site.ann) == PNG
    assert [c["field"] for c in changes(site.ann)] == ["name"]
    publish(site.ann)
    assert picture_of(site.visitor) == PNG
    site.ann.delete(f"{P1}/picture")
    assert picture_of(site.ann) is None
    assert picture_of(site.visitor) == PNG
    publish(site.ann)
    assert picture_of(site.visitor) is None
    assert list((site.repo / "src" / "media").glob("*.png")) == []


def test_undo_works_in_a_draft_also_for_pictures(site: Site) -> None:
    upload(site.ann, PNG + b"published")
    publish(site.ann)
    files = {"file": ("b.png", PNG + b"draft", "image/png")}
    replaced = site.ann.post(f"{P1}/picture", files=files, data={"alt": "a face"})
    undone = site.ann.post("/api/changesets", json=replaced.json()["inverse"])
    assert undone.status_code == 200, undone.text
    assert picture_of(site.ann) == PNG + b"published"
    assert changes(site.ann) == []


def test_a_change_from_git_reaches_a_draft(site: Site) -> None:
    edit(site.ann, notes="mine")
    file = note_file(site.repo, "e1")
    file.write_text(file.read_text().replace("sum Test Event A", "from git"))
    assert site.ann.get(E1).json()["summary"] == "from git"
    assert site.ann.get(P1).json()["notes"] == "mine"


def test_an_empty_draft_is_not_published(site: Site) -> None:
    assert codes(publish(site.ann)) == ["empty_draft"]


def test_a_dry_run_changes_no_draft(site: Site) -> None:
    version = site.ann.get(P1).json()["version"]
    op = {"op": "update_note", "note": {"guid": "p1"}, "version": version}
    body = {"dry_run": True, "ops": [{**op, "fields": {"notes": "x"}}]}
    assert site.ann.post("/api/changesets", json=body).status_code == 200
    assert changes(site.ann) == []


def test_a_wrong_edit_is_refused_like_in_the_local_app(site: Site) -> None:
    version = site.ann.get(P1).json()["version"]
    bad = {"version": version, "fields": {"notes": "<script>x</script>"}}
    assert codes(site.ann.patch(P1, json=bad)) == ["bad_html"]
    old = {"version": "old", "fields": {"notes": "x"}}
    assert codes(site.ann.patch(P1, json=old)) == ["version_conflict"]
    assert changes(site.ann) == []
