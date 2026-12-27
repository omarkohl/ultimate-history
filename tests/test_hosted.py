import json
import re
import subprocess
import threading
from collections.abc import Iterator
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path
from typing import Any
from urllib.parse import parse_qs, urlparse

import pytest
from fastapi.testclient import TestClient

from tests.factories import PERIOD, REGION, make_repo, note_file
from uh import auth, health
from uh.api import build_api
from uh.app import create_store, hosted_config
from uh.auth import (
    LOCAL_ONLY,
    OPEN_WRITES,
    GithubUser,
    Hosting,
    LoginError,
    github_fetcher,
)
from uh.drafts import Drafts
from uh.model import note_id
from uh.publish import Publisher, author_of

URL = "https://history.example.org"
P1 = f"/api/notes/{note_id('p1')}"


def git(cwd: Path, *args: str) -> str:
    done = subprocess.run(
        ["git", "-c", "user.name=T", "-c", "user.email=t@example.org", *args],
        cwd=cwd,
        check=True,
        capture_output=True,
        text=True,
    )
    return done.stdout.strip()


def fetch_user(code: str) -> GithubUser:
    known = {"editor": GithubUser("Test-Editor", 1), "guest": GithubUser("guest", 2)}
    if code not in known:
        raise LoginError("bad code")
    return known[code]


def hosting(**over: Any) -> Hosting:
    fields: dict[str, Any] = {
        "public_url": URL,
        "session_secret": "s" * 32,
        "client_id": "client",
        "editors": frozenset({"test-editor"}),
        "fetch_user": fetch_user,
    }
    return Hosting(**{**fields, **over})


def client_for(repo: Path, **over: Any) -> TestClient:
    store = create_store(repo)
    drafts = Drafts(repo / "drafts.sqlite", store)
    app = build_api(store, 8765, hosting=hosting(**over), drafts=drafts)
    return TestClient(app, base_url=URL, follow_redirects=False)


@pytest.fixture
def site(tmp_path: Path) -> TestClient:
    return client_for(make_repo(tmp_path))


def login(client: TestClient, code: str = "editor") -> Any:
    start = client.get("/auth/login")
    query = parse_qs(urlparse(start.headers["location"]).query)
    return client.get(f"/auth/callback?code={code}&state={query['state'][0]}")


def codes(response: Any) -> list[str]:
    return [e["code"] for e in response.json()["errors"]]


def test_visitors_can_read_everything_they_need(site: TestClient) -> None:
    for path in ("/api/snapshot", "/api/notes?q=test", P1, "/api/tags", "/api/status"):
        assert site.get(path).status_code == 200, path
    assert site.get("/api/session").json() == {
        "hosted": True,
        "can_edit": False,
        "can_publish": False,
        "can_login": True,
        "user": None,
        "privacy": None,
        "version": "",
    }


def test_no_write_route_accepts_a_visitor_or_a_guest(site: TestClient) -> None:
    schema = site.get("/openapi.json").json()
    writes = [
        (method, re.sub(r"\{\w+\}", note_id("p1"), path))
        for path, methods in schema["paths"].items()
        for method in methods
        if method not in ("get", "head", "options")
        and path not in LOCAL_ONLY
        and (method.upper(), path) not in OPEN_WRITES
    ]
    assert len(writes) == 17
    for method, path in writes:
        assert codes(site.request(method, path, json={})) == ["login_required"], path
    login(site, "guest")
    for method, path in writes:
        assert codes(site.request(method, path, json={})) == ["not_an_editor"], path


def test_routes_for_the_own_computer_are_off(site: TestClient) -> None:
    login(site)
    for path in ("/api/sync", "/api/query"):
        response = site.post(path, json={"sql": "SELECT 1"})
        assert (response.status_code, codes(response)) == (403, ["local_only"]), path


def test_reads_that_cost_much_need_an_editor(site: TestClient) -> None:
    assert codes(site.get("/api/validate")) == ["login_required"]
    assert codes(site.get("/api/events")) == ["login_required"]
    login(site)
    assert site.get("/api/validate").status_code == 200


def test_an_editor_signs_in_edits_and_signs_out(site: TestClient) -> None:
    done = login(site)
    assert (done.status_code, done.headers["location"]) == (303, "/")
    cookie = done.headers["set-cookie"].lower()
    assert "httponly" in cookie
    assert "secure" in cookie
    assert "samesite=lax" in cookie
    session = site.get("/api/session").json()
    assert (session["user"], session["can_edit"]) == ("Test-Editor", True)

    version = site.get(P1).json()["version"]
    body = {"version": version, "fields": {"notes": "new"}}
    assert site.patch(P1, json=body).status_code == 200
    assert site.get(P1).json()["notes"] == "new"

    assert site.post("/auth/logout").status_code == 204
    assert site.get("/api/session").json()["user"] is None


def test_a_login_needs_the_state_of_the_same_browser(site: TestClient) -> None:
    for path in ("/auth/callback?code=editor&state=x", "/auth/callback?code=editor"):
        assert codes(site.get(path)) == ["login_failed"]
    site.get("/auth/login")
    assert codes(site.get("/auth/callback?code=editor&state=")) == ["login_failed"]
    assert codes(login(site, "wrong")) == ["login_failed"]
    assert site.get("/api/session").json()["user"] is None


def test_a_star_lets_every_signed_in_user_edit(tmp_path: Path) -> None:
    site = client_for(make_repo(tmp_path), editors=frozenset({"*"}))
    login(site, "guest")
    assert site.get("/api/session").json()["can_edit"] is True


def test_a_removed_editor_loses_access_at_once(tmp_path: Path) -> None:
    repo = make_repo(tmp_path)
    before = client_for(repo)
    login(before)
    after = client_for(repo, editors=frozenset())
    after.cookies = before.cookies
    assert after.get("/api/session").json()["user"] == "Test-Editor"
    assert codes(after.delete(P1)) == ["not_an_editor"]


def test_without_a_github_app_the_site_is_read_only(tmp_path: Path) -> None:
    site = client_for(make_repo(tmp_path), client_id="")
    assert site.get("/api/session").json()["can_login"] is False
    assert site.get("/auth/login").status_code == 404


def test_only_the_public_host_and_origin_are_accepted(site: TestClient) -> None:
    login(site)
    evil = {"Origin": "https://evil.example"}
    assert codes(site.delete(P1, headers=evil)) == ["forbidden_origin"]
    assert codes(site.post("/auth/logout", headers=evil)) == ["forbidden_origin"]
    assert codes(site.get("/", headers={"Host": "localhost"})) == ["forbidden_host"]


def test_pages_have_security_headers(site: TestClient) -> None:
    headers = site.get("/api/tags").headers
    assert "default-src 'self'" in headers["content-security-policy"]
    assert headers["x-content-type-options"] == "nosniff"
    assert "strict-transport-security" in headers


def test_the_app_tells_its_version(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("UH_VERSION", "1.2.3")
    app = build_api(create_store(make_repo(tmp_path)), 8765)
    local = TestClient(app, base_url="http://127.0.0.1:8765")
    assert local.get("/api/session").json()["version"] == "1.2.3"


def test_the_local_app_has_no_login(tmp_path: Path) -> None:
    app = build_api(create_store(make_repo(tmp_path)), 8765)
    local = TestClient(app, base_url="http://127.0.0.1:8765")
    assert local.get("/api/session").json() == {
        "hosted": False,
        "can_edit": True,
        "can_publish": True,
        "can_login": False,
        "user": None,
        "privacy": None,
        "version": "",
    }
    assert local.get("/auth/login").status_code == 404


# Publishing: every published draft becomes a commit on a branch of the remote.


@pytest.fixture(autouse=True)
def no_git_identity(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    config = tmp_path / "gitconfig"
    config.write_text("[user]\n\tuseConfigOnly = true\n")
    monkeypatch.setenv("GIT_CONFIG_GLOBAL", str(config))
    monkeypatch.setenv("GIT_CONFIG_SYSTEM", str(config))


@pytest.fixture
def remote(tmp_path: Path) -> Path:
    work = make_repo(tmp_path / "work")
    (work / ".gitignore").write_text(".cache/\n")
    (work / "src" / "media" / "keep.txt").write_text("")
    git(work, "init", "-q", "-b", "main")
    git(work, "add", "-A")
    git(work, "commit", "-qm", "start")
    bare = tmp_path / "remote.git"
    git(tmp_path, "clone", "-q", "--bare", str(work), str(bare))
    git(work, "remote", "add", "origin", str(bare))
    return bare


def publisher(remote: Path, name: str = "clone") -> Publisher:
    return Publisher(remote.parent / name, str(remote), "web-edits", "main", "")


def edit(client: TestClient, notes: str, message: str = "") -> None:
    version = client.get(P1).json()["version"]
    body = {"version": version, "fields": {"notes": notes}}
    assert client.patch(P1, json=body).status_code == 200
    published = client.post("/api/draft/publish", json={"message": message})
    assert published.status_code == 200, published.text


def hosted_client(p: Publisher) -> TestClient:
    p.prepare()
    store = create_store(p.repo_dir)
    p.attach(store)
    drafts = Drafts(p.repo_dir.with_suffix(".sqlite"), store)
    app = build_api(store, 8765, hosting=hosting(), publisher=p, drafts=drafts)
    client = TestClient(app, base_url=URL, follow_redirects=False)
    login(client)
    return client


def test_each_published_draft_is_a_commit_by_its_editor(remote: Path) -> None:
    p = publisher(remote)
    client = hosted_client(p)
    edit(client, "one")
    edit(client, "two")
    assert client.get("/api/status").json()["unpublished"] == 2
    p.cycle()
    assert client.get("/api/status").json()["unpublished"] == 0
    log = git(remote, "log", "--format=%an <%ae>|%s", "main..web-edits").splitlines()
    assert (
        log
        == [
            "Test-Editor <1+Test-Editor@users.noreply.github.com>"
            "|data: edit Test Person A"
        ]
        * 2
    )
    assert "two" in git(remote, "show", "web-edits:src/data/notes/cDE.json")


def test_the_commit_subject_of_an_edit_is_short(remote: Path) -> None:
    client = hosted_client(publisher(remote))
    body = {
        "version": client.get(P1).json()["version"],
        "fields": {"name": "Long " * 30 + "Name"},
    }
    assert client.patch(P1, json=body).status_code == 200
    assert client.post("/api/draft/publish", json={}).status_code == 200
    subject = git(remote.parent / "clone", "log", "-1", "--format=%s")
    assert subject.startswith("data: edit Long Long")
    assert len(subject) <= 72


def test_the_editor_can_write_the_commit_message(remote: Path) -> None:
    client = hosted_client(publisher(remote))
    edit(client, "x", "better  notes\n\nSigned-off-by: somebody else")
    message = git(remote.parent / "clone", "log", "-1", "--format=%B")
    assert message == "data: better notes Signed-off-by: somebody else"


def test_changes_of_main_arrive_and_keep_the_edits(remote: Path) -> None:
    p = publisher(remote)
    client = hosted_client(p)
    edit(client, "from the web")
    work = remote.parent / "work"
    event = note_file(work, "e1")
    event.write_text(event.read_text().replace("sum Test Event A", "better"))
    git(work, "commit", "-qam", "main moves")
    git(work, "push", "-q", "origin", "main")
    p.cycle()
    found = client.get("/api/notes?q=Test Event A").json()[0]["id"]
    assert client.get(f"/api/notes/{found}").json()["summary"] == "better"
    assert client.get(P1).json()["notes"] == "from the web"
    assert "better" in git(remote, "show", "web-edits:src/data/notes/ZTE.json")


@pytest.mark.parametrize("theirs", ["conflict", "broken"])
def test_a_merge_that_does_not_work_changes_nothing(remote: Path, theirs: str) -> None:
    p = publisher(remote)
    client = hosted_client(p)
    edit(client, "mine")
    work = remote.parent / "work"
    if theirs == "conflict":
        file = note_file(work, "p1")
        text = file.read_text()
        file.write_text(text.replace('  "tags"', '  "notes": "theirs",\n  "tags"'))
    else:
        (work / "src" / "data" / "tags.json").write_text("broken\n")
    git(work, "commit", "-qam", "bad for the merge")
    git(work, "push", "-q", "origin", "main")
    p.cycle()
    status = client.get("/api/status").json()
    assert (status["files_valid"], status["merge_failed"]) == (True, True)
    assert client.get(P1).json()["notes"] == "mine"
    assert git(p.repo_dir, "status", "--porcelain") == ""
    edit(client, "still works")


def test_a_restart_keeps_edits_that_were_not_pushed(remote: Path) -> None:
    edit(hosted_client(publisher(remote)), "before the restart")
    p = publisher(remote)
    again = hosted_client(p)
    assert again.get(P1).json()["notes"] == "before the restart"
    p.cycle()
    fresh = publisher(remote, "other-server")
    assert hosted_client(fresh).get(P1).json()["notes"] == "before the restart"


def test_a_failed_push_is_retried(remote: Path) -> None:
    p = publisher(remote)
    client = hosted_client(p)
    edit(client, "kept")
    away = remote.with_name("away.git")
    remote.rename(away)
    p.cycle()
    assert client.get("/api/status").json()["unpublished"] == 1
    away.rename(remote)
    p.cycle()
    assert client.get("/api/status").json()["unpublished"] == 0


def test_the_token_is_not_in_the_clone_or_the_arguments(remote: Path) -> None:
    p = Publisher(remote.parent / "c", str(remote), "web-edits", "main", "secret-token")
    p.prepare()
    config = (p.repo_dir / ".git" / "config").read_text()
    assert "secret-token" not in config
    assert "secret-token" not in repr(p)


def test_author_of_a_local_change_has_no_address() -> None:
    assert author_of("local") == "local <noreply@localhost>"


def test_new_notes_can_be_created_by_an_editor(remote: Path) -> None:
    client = hosted_client(publisher(remote))
    body = {
        "type": "person",
        "fields": {"name": "Test Person N", "known_for": "n", "date_start": "1900"},
        "tags": [PERIOD, REGION],
    }
    assert client.post("/api/notes", json=body).status_code == 200


ENV = {
    "UH_PUBLIC_URL": f"{URL}/",
    "UH_GIT_REMOTE": "https://git.example.org/x.git",
    "UH_SESSION_SECRET": "s" * 32,
    "UH_GITHUB_CLIENT_ID": "client",
    "UH_GITHUB_CLIENT_SECRET": "secret",
    "UH_EDITORS": "Test-Editor, other",
}


def test_settings_come_from_the_environment() -> None:
    config = hosted_config(ENV)
    assert config.hosting.public_url == URL
    assert config.hosting.may_edit(GithubUser("TEST-editor", 1))
    assert not config.hosting.may_edit(GithubUser("guest", 2))
    assert (config.branch, config.upstream) == ("web-edits", "main")
    secrets = {**ENV, "UH_SESSION_SECRET": "k" * 40, "UH_GIT_TOKEN": "git-token"}
    shown = repr(hosted_config(secrets))
    assert "k" * 40 not in shown
    assert "git-token" not in shown


@pytest.mark.parametrize(
    ("name", "value"),
    [
        ("UH_PUBLIC_URL", ""),
        ("UH_PUBLIC_URL", "history.example.org"),
        ("UH_GIT_REMOTE", ""),
        ("UH_SESSION_SECRET", "short"),
        ("UH_GITHUB_CLIENT_SECRET", ""),
        ("UH_GIT_BRANCH", "main"),
    ],
)
def test_wrong_settings_stop_the_start(name: str, value: str) -> None:
    with pytest.raises(SystemExit, match=name):
        hosted_config({**ENV, name: value})


def test_a_read_only_site_needs_no_secrets() -> None:
    env = {k: ENV[k] for k in ("UH_PUBLIC_URL", "UH_GIT_REMOTE")}
    assert hosted_config(env).hosting.client_id == ""


class FakeWeb(BaseHTTPRequestHandler):
    def reply(self, body: dict[str, Any]) -> None:
        self.send_response(200)
        self.end_headers()
        self.wfile.write(json.dumps(body).encode())

    def do_POST(self) -> None:
        sent = self.rfile.read(int(self.headers["Content-Length"])).decode()
        fields = parse_qs(sent)
        good = fields["code"] == ["good"] and fields["client_secret"] == ["secret"]
        self.reply({"access_token": "t"} if good else {"error": "bad_code"})

    def do_GET(self) -> None:
        if self.path == "/api/status":
            self.reply({"files_valid": self.headers["Host"] == "history.example.org"})
        elif self.headers["Authorization"] == "Bearer t":
            self.reply({"login": "someone", "id": 7})
        else:
            self.reply({})

    def log_message(self, format: str, *args: object) -> None:
        pass


@pytest.fixture
def web() -> Iterator[int]:
    server = HTTPServer(("127.0.0.1", 0), FakeWeb)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    yield server.server_port
    server.shutdown()
    server.server_close()


def test_the_login_code_is_exchanged_for_a_user(
    web: int, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(auth, "TOKEN_URL", f"http://127.0.0.1:{web}/token")
    monkeypatch.setattr(auth, "USER_URL", f"http://127.0.0.1:{web}/user")
    assert github_fetcher("client", "secret")("good") == GithubUser("someone", 7)
    with pytest.raises(LoginError, match="refused"):
        github_fetcher("client", "secret")("bad")
    monkeypatch.setattr(auth, "TOKEN_URL", "http://127.0.0.1:1/token")
    with pytest.raises(LoginError, match="did not answer"):
        github_fetcher("client", "secret")("good")


def test_the_health_check_asks_with_the_public_host(
    web: int, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setenv("UH_PORT", str(web))
    monkeypatch.setenv("UH_PUBLIC_URL", URL)
    assert health.main() == 0
    monkeypatch.setenv("UH_PUBLIC_URL", "https://other.example.org")
    assert health.main() == 1
    monkeypatch.setenv("UH_PORT", "1")
    assert health.main() == 1
