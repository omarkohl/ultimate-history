import asyncio
import os
import signal
import socket
import subprocess
import sys
import threading
import time
import typing
import urllib.error
import urllib.request
from dataclasses import replace
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient

from tests.factories import PERIOD, REGION, dataset, event, make_repo, person
from uh.api import event_stream
from uh.app import ServeConfig, create_app, create_store, parse_serve_args
from uh.changeset import Changeset, Op
from uh.model import Relation, note_id
from uh.store import Store

PORT = 8765
ORIGIN = f"http://127.0.0.1:{PORT}"
ROOT = Path(__file__).resolve().parent.parent


def client_for(repo: Path) -> TestClient:
    return TestClient(create_app(repo, PORT, ui=False), base_url=ORIGIN)


@pytest.fixture
def client(tmp_path: Path) -> TestClient:
    return client_for(make_repo(tmp_path))


def nid(guid: str) -> str:
    return note_id(guid)


def create_body(name: str = "Test Person N") -> dict[str, Any]:
    return {
        "type": "person",
        "fields": {"name": name, "known_for": "n", "date_start": "1900"},
        "tags": [PERIOD, REGION],
    }


def version_of(client: TestClient, guid: str) -> str:
    return str(client.get(f"/api/notes/{nid(guid)}").json()["version"])


def error_codes(response: Any) -> list[str]:
    return [e["code"] for e in response.json()["errors"]]


def test_snapshot_has_everything_an_etag_and_revalidates(client: TestClient) -> None:
    first = client.get("/api/snapshot")
    body = first.json()
    assert {n["guid"] for n in body["notes"]} == {"p1", "p2", "e1", "q1"}
    assert body["notes"][0]["id"] == nid(body["notes"][0]["guid"])
    assert body["relations"][0]["description"] == "x"
    assert {t["name"] for t in body["tags"]} >= {REGION, PERIOD}
    etag = first.headers["etag"]
    assert etag == f'"{body["boot"]}-{body["revision"]}"'
    assert (
        client.get("/api/snapshot", headers={"If-None-Match": etag}).status_code == 304
    )
    client.post("/api/notes", json=create_body())
    assert client.get("/api/snapshot").headers["etag"] != etag


def test_a_period_is_created_and_edited_like_other_notes(tmp_path: Path) -> None:
    repo = make_repo(tmp_path)
    client = client_for(repo)
    body = {
        "type": "period",
        "fields": {
            "name": "Test Era",
            "summary": "a test",
            "date_start": "1700",
            "source_license": "https://example.org",
        },
        "tags": [REGION],
    }
    created = client.post("/api/notes", json=body)
    assert created.status_code == 200, created.text
    [era] = [
        n for n in client.get("/api/snapshot").json()["notes"] if n["type"] == "period"
    ]
    assert (era["name"], era["date_end"]) == ("Test Era", "")
    assert '"Test Era","a test","1700"' in (repo / "src/data/period.csv").read_text(
        encoding="utf-8"
    )
    hits = client.get("/api/notes", params={"type": "period"}).json()
    assert [h["title"] for h in hits] == ["Test Era"]


def test_search_filters_and_note_detail_with_incoming_relations(
    client: TestClient,
) -> None:
    hits = client.get("/api/notes", params={"q": "person a", "type": "person"}).json()
    assert [h["guid"] for h in hits] == ["p1"]
    assert hits[0]["id"] == nid("p1")
    assert len(client.get("/api/notes", params={"tag": REGION}).json()) == 4
    assert client.get("/api/notes", params={"q": "zzz"}).json() == []
    detail = client.get(f"/api/notes/{nid('p2')}").json()
    assert detail["name"] == "Test Person B"
    assert [r["source_guid"] for r in detail["incoming"]] == ["p1"]
    assert (
        client.get(f"/api/notes/{nid('p1')}").json()["outgoing"][0]["target_guid"]
        == "p2"
    )


def test_unknown_and_malformed_ids_are_404_in_the_error_shape(
    client: TestClient,
) -> None:
    for note in (nid("nope"), "!!!"):
        response = client.get(f"/api/notes/{note}")
        assert response.status_code == 404
        assert error_codes(response) == ["not_found"]


def test_create_patch_delete_through_crud_endpoints(
    client: TestClient, tmp_path: Path
) -> None:
    created = client.post("/api/notes", json={**create_body(), "ref": "n"})
    assert created.status_code == 200
    guid = created.json()["created"]["n"]
    assert "Test Person N" in (tmp_path / "src" / "data" / "person.csv").read_text()

    version = version_of(client, guid)
    missing = client.patch(f"/api/notes/{nid(guid)}", json={"fields": {"notes": "x"}})
    assert (missing.status_code, error_codes(missing)) == (422, ["version_required"])
    stale = client.patch(
        f"/api/notes/{nid(guid)}", json={"version": "stale", "fields": {"notes": "x"}}
    )
    assert (stale.status_code, error_codes(stale)) == (409, ["version_conflict"])
    ok = client.patch(
        f"/api/notes/{nid(guid)}", json={"version": version, "fields": {"notes": "x"}}
    )
    assert ok.status_code == 200
    assert client.get(f"/api/notes/{nid(guid)}").json()["notes"] == "x"

    version = version_of(client, guid)
    gone = client.delete(f"/api/notes/{nid(guid)}", params={"version": version})
    assert gone.status_code == 200
    assert client.get(f"/api/notes/{nid(guid)}").status_code == 404


def test_delete_with_incoming_relations_is_409_unless_forced(
    client: TestClient,
) -> None:
    version = version_of(client, "p2")
    refused = client.delete(f"/api/notes/{nid('p2')}", params={"version": version})
    assert (refused.status_code, error_codes(refused)) == (
        409,
        ["has_incoming_relations"],
    )
    forced = client.delete(
        f"/api/notes/{nid('p2')}", params={"version": version, "force": "true"}
    )
    assert forced.status_code == 200
    assert client.get(f"/api/notes/{nid('p1')}").json()["outgoing"] == []


def test_relation_endpoints(client: TestClient) -> None:
    url = f"/api/notes/{nid('p2')}/relations/{nid('e1')}"
    put = client.put(
        url, json={"description": "took part", "reverse_description": "had"}
    )
    assert put.status_code == 200
    assert {
        (r["source_guid"], r["target_guid"], r["important"])
        for r in put.json()["relations"]
    } == {
        ("p2", "e1", True),
        ("e1", "p2", True),
    }
    assert (
        client.get(f"/api/notes/{nid('e1')}").json()["outgoing"][0]["description"]
        == "had"
    )
    assert client.delete(url).status_code == 200
    assert client.delete(url).status_code == 422
    assert (
        client.put(
            f"/api/notes/{nid('p2')}/relations/{nid('p2')}", json={"description": ""}
        ).status_code
        == 422
    )


def test_changeset_endpoint_dry_run_errors_and_inverse(client: TestClient) -> None:
    op = {
        "op": "update_note",
        "note": {"guid": "p1"},
        "version": version_of(client, "p1"),
        "fields": {"notes": "x"},
    }
    dry = client.post("/api/changesets", json={"ops": [op], "dry_run": True})
    assert dry.json()["dry_run"] is True
    assert client.get(f"/api/notes/{nid('p1')}").json()["notes"] == ""
    real = client.post("/api/changesets", json={"ops": [op]}).json()
    assert real["versions"]["p1"] == version_of(client, "p1")
    undo = client.post("/api/changesets", json=real["inverse"])
    assert undo.status_code == 200
    assert client.get(f"/api/notes/{nid('p1')}").json()["notes"] == ""

    bad = client.post(
        "/api/changesets",
        json={
            "ops": [
                {
                    "op": "delete_relation",
                    "source": {"guid": "p1"},
                    "target": {"guid": "e1"},
                }
            ]
        },
    )
    assert bad.status_code == 422
    assert bad.json()["errors"][0] == {
        "op": 0,
        "field": "target",
        "code": "unknown_relation",
        "message": "no such relation",
    }


def test_malformed_requests_use_the_error_shape(client: TestClient) -> None:
    response = client.post("/api/changesets", json={"ops": [{"op": "explode"}]})
    assert response.status_code == 422
    assert set(response.json()["errors"][0]) == {"op", "field", "code", "message"}
    assert client.get("/api/nothing").json()["errors"][0]["code"] == "not_found"


def test_uploads_pictures_and_media(client: TestClient, tmp_path: Path) -> None:
    upload = client.post(
        "/api/uploads", files={"file": ("a.png", b"bytes", "image/png")}
    )
    assert upload.status_code == 200
    assert upload.json()["upload_id"].endswith(".png")
    bad = client.post(
        "/api/uploads", files={"file": ("a.exe", b"x", "application/octet-stream")}
    )
    assert (bad.status_code, error_codes(bad)) == (422, ["bad_upload"])

    picture = client.post(
        f"/api/notes/{nid('p1')}/picture",
        files={"file": ("b.jpg", b"jpeg", "image/jpeg")},
        data={"alt": "Alt text"},
    )
    assert picture.status_code == 200
    detail = client.get(f"/api/notes/{nid('p1')}").json()
    assert (detail["picture"], detail["picture_alt"]) == (
        "uh_test-person-a.jpg",
        "Alt text",
    )
    assert client.get("/media/uh_test-person-a.jpg").content == b"jpeg"
    assert client.get("/media/..%2Fdata%2Fperson.csv").status_code == 404
    assert client.get("/media/missing.png").status_code == 404

    assert client.delete(f"/api/notes/{nid('p1')}/picture").status_code == 200
    assert client.get("/media/uh_test-person-a.jpg").status_code == 404
    assert client.delete(f"/api/notes/{nid('p1')}/picture").status_code == 422


def test_validate_tags_status_and_query(client: TestClient) -> None:
    assert client.get("/api/validate").json()["errors"] == []
    tags = {t["name"]: t["count"] for t in client.get("/api/tags").json()}
    assert tags[REGION] == 4
    assert tags["UH::Region::Asia"] == 0
    status = client.get("/api/status").json()
    assert (status["files_valid"], status["errors"]) == (True, [])
    result = client.post("/api/query", json={"sql": "SELECT count(*) AS n FROM note"})
    assert result.json() == {"columns": ["n"], "rows": [[4]]}
    refused = client.post("/api/query", json={"sql": "DELETE FROM note"})
    assert (refused.status_code, error_codes(refused)) == (422, ["query_error"])


def test_validate_reports_data_errors_and_curation_candidates(tmp_path: Path) -> None:
    targets = [person(f"t{i}", f"T{i}") for i in range(2)]
    ds = dataset(
        person("p1", "A", date_start="bad"),
        *targets,
        relations=(Relation("p1", "t0", "", True), Relation("p1", "t1", "", False)),
    )
    report = client_for(make_repo(tmp_path, ds)).get("/api/validate").json()
    assert [e["code"] for e in report["errors"]] == ["invalid_date"]
    assert report["free_slots"] == [
        {
            "guid": "p1",
            "id": nid("p1"),
            "kind": "person",
            "free": 4,
            "extra_relations": 1,
        }
    ]


def test_validate_lists_period_tags_that_do_not_fit_the_dates(tmp_path: Path) -> None:
    kepler = person("p1", "Kepler", date_start="1571", date_end="1630")
    tags = (
        "UH::Region::Europe",
        "UH::Period::17th_Century",
        "UH::Period::19th_Century",
    )
    ds = dataset(replace(kepler, tags=tags), person("p2", "Undated"))
    report = client_for(make_repo(tmp_path, ds)).get("/api/validate").json()
    assert report["period_tags"] == [
        {
            "guid": "p1",
            "id": nid("p1"),
            "missing": ["UH::Period::16th_Century"],
            "extra": ["UH::Period::19th_Century"],
        }
    ]


def test_invalid_files_block_writes_and_show_in_status(tmp_path: Path) -> None:
    repo = make_repo(tmp_path)
    client = client_for(repo)
    path = repo / "src" / "data" / "qa.csv"
    path.write_bytes(path.read_bytes().replace(b'"answer"', b'"answr"'))
    status = client.get("/api/status").json()
    assert status["files_valid"] is False
    assert {e["code"] for e in status["errors"]} >= {"unknown_column"}
    refused = client.post("/api/notes", json=create_body())
    assert (refused.status_code, error_codes(refused)) == (409, ["files_invalid"])
    assert client.get("/api/snapshot").status_code == 200


def test_external_edits_are_visible_on_the_next_request(tmp_path: Path) -> None:
    repo = make_repo(tmp_path)
    client = client_for(repo)
    assert (
        client.get(f"/api/notes/{nid('p1')}").json()["known_for"]
        == "known Test Person A"
    )
    path = repo / "src" / "data" / "person.csv"
    path.write_bytes(path.read_bytes().replace(b"known Test Person A", b"external"))
    assert client.get(f"/api/notes/{nid('p1')}").json()["known_for"] == "external"


def test_candidates_by_time_overlap_and_shared_tags(tmp_path: Path) -> None:
    ds = dataset(
        person("p1", "A", date_start="1800", date_end="1850"),
        person("p2", "Overlaps", date_start="1840", date_end="1900"),
        person("p3", "Later", date_start="1900", date_end="1950"),
        event("e1", "Inside", date_start="1810"),
    )
    client = client_for(make_repo(tmp_path, ds))
    found = client.get(f"/api/notes/{nid('p1')}/candidates").json()
    assert [c["guid"] for c in found] == ["e1", "p2"]


def test_host_header_must_be_local(client: TestClient) -> None:
    assert (
        client.get("/api/status", headers={"Host": "evil.example"}).status_code == 403
    )
    assert (
        client.get("/api/status", headers={"Host": f"localhost:{PORT}"}).status_code
        == 200
    )
    assert client.get("/api/status", headers={"Host": "127.0.0.1:9"}).status_code == 403


def test_origin_must_be_the_servers_own_for_writes(client: TestClient) -> None:
    evil = {"Origin": "https://evil.example"}
    refused = client.post("/api/notes", json=create_body(), headers=evil)
    assert (refused.status_code, error_codes(refused)) == (403, ["forbidden_origin"])
    assert (
        client.post(
            "/api/notes", json=create_body(), headers={"Origin": ORIGIN}
        ).status_code
        == 200
    )
    assert client.get("/api/status", headers=evil).status_code == 200


def test_every_write_route_refuses_a_foreign_origin(client: TestClient) -> None:
    paths = client.get("/openapi.json").json()["paths"]
    routes = [
        (method.upper(), path)
        for path, operations in paths.items()
        for method in operations
        if method.upper() not in ("GET", "HEAD", "OPTIONS")
    ]
    assert len(routes) >= 8
    for method, path in routes:
        url = path.replace("{id}", "x").replace("{target_id}", "y")
        response = client.request(
            method, url, headers={"Origin": "https://evil.example"}
        )
        assert response.status_code == 403, (method, path)


def test_every_changeset_op_has_a_valid_example_in_openapi(client: TestClient) -> None:
    schemas = client.get("/openapi.json").json()["components"]["schemas"]
    models = typing.get_args(typing.get_args(Op)[0])
    assert len(models) == 7
    for model in models:
        examples = schemas[model.__name__].get("examples")
        assert examples, model.__name__
        for example in examples:
            model.model_validate(example)
            assert (
                example["op"] == typing.get_args(model.model_fields["op"].annotation)[0]
            )


def test_oversized_bodies_are_refused(client: TestClient) -> None:
    big_json = client.post(
        "/api/query",
        content=b"x" * 2_000_000,
        headers={"Content-Type": "application/json"},
    )
    assert (big_json.status_code, error_codes(big_json)) == (413, ["too_large"])
    big_file = client.post(
        "/api/uploads", files={"file": ("a.png", b"x" * 11_000_000, "image/png")}
    )
    assert (big_file.status_code, error_codes(big_file)) == (413, ["too_large"])


def test_events_stream_sends_the_revision(tmp_path: Path) -> None:
    client = client_for(make_repo(tmp_path))
    with client.stream("GET", "/api/events") as response:
        assert response.headers["content-type"].startswith("text/event-stream")
        first = next(response.iter_lines())
    assert first == 'data: {"revision": 0}'


def test_event_stream_announces_new_revisions(tmp_path: Path) -> None:
    store = create_store(make_repo(tmp_path))

    async def scenario() -> list[str]:
        stream = event_stream(store, threading.Event(), poll=0.01)
        seen = [await anext(stream)]
        store.write(
            Changeset.model_validate(
                {
                    "ops": [
                        {
                            "op": "create_note",
                            "type": "qa",
                            "fields": {"question": "Q2?"},
                            "tags": [PERIOD, REGION],
                        }
                    ]
                }
            )
        )
        seen.append(await asyncio.wait_for(anext(stream), 2))
        await stream.aclose()
        return seen

    assert asyncio.run(scenario()) == [
        'data: {"revision": 0}\n\n',
        'data: {"revision": 1}\n\n',
    ]


def test_serve_arguments(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("UH_PORT", raising=False)
    assert parse_serve_args([]) == ServeConfig(port=8765, ui=True, repo=ROOT)
    assert parse_serve_args(["--port", "9000", "--no-ui"]).port == 9000
    assert parse_serve_args(["--no-ui"]).ui is False
    monkeypatch.setenv("UH_PORT", "9100")
    assert parse_serve_args([]).port == 9100
    assert parse_serve_args(["--port", "9000"]).port == 9000


def free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return int(s.getsockname()[1])


def test_serve_command_listens_on_loopback_only(tmp_path: Path) -> None:
    repo = make_repo(tmp_path)
    port = free_port()
    process = subprocess.Popen(
        [
            sys.executable,
            str(ROOT / "main.py"),
            "serve",
            "--no-ui",
            "--port",
            str(port),
            "--repo",
            str(repo),
        ],
        cwd=ROOT,
        env={**os.environ, "PYTHONPATH": str(ROOT)},
    )
    try:
        url = f"http://127.0.0.1:{port}/api/status"
        for _ in range(100):
            try:
                with urllib.request.urlopen(url, timeout=1) as response:
                    assert response.status == 200
                    break
            except (urllib.error.URLError, ConnectionError):
                time.sleep(0.1)
        else:
            pytest.fail("server did not start")
        other = [
            ip
            for ip in socket.gethostbyname_ex(socket.gethostname())[2]
            if not ip.startswith("127.")
        ]
        for ip in other[:1]:
            with (
                pytest.raises(ConnectionRefusedError),
                socket.create_connection((ip, port), timeout=1),
            ):
                pass
    finally:
        process.terminate()
        process.wait(timeout=10)


def test_etag_differs_between_server_starts(tmp_path: Path) -> None:
    repo = make_repo(tmp_path)
    first = client_for(repo).get("/api/snapshot").headers["etag"]
    assert client_for(repo).get("/api/snapshot").headers["etag"] != first


def test_if_none_match_accepts_weak_validators_and_lists(client: TestClient) -> None:
    etag = client.get("/api/snapshot").headers["etag"]
    for header in (f"W/{etag}", f'"other", {etag}', "*"):
        response = client.get("/api/snapshot", headers={"If-None-Match": header})
        assert response.status_code == 304, header


def test_blob_results_are_hex_encoded(client: TestClient) -> None:
    result = client.post("/api/query", json={"sql": "SELECT x'ff00' AS b"})
    assert result.json() == {"columns": ["b"], "rows": [["ff00"]]}


def test_unexpected_failures_use_the_error_shape(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    client = TestClient(
        create_app(make_repo(tmp_path), PORT, ui=False),
        base_url=ORIGIN,
        raise_server_exceptions=False,
    )

    def boom(self: Store) -> bool:
        raise RuntimeError("boom")

    monkeypatch.setattr(Store, "refresh", boom)
    response = client.get("/api/status")
    assert (response.status_code, error_codes(response)) == (500, ["internal_error"])


def test_request_models_have_examples_in_openapi(client: TestClient) -> None:
    schemas = client.get("/openapi.json").json()["components"]["schemas"]
    for name in ("CreateIn", "PatchIn", "RelationIn", "QueryIn"):
        assert schemas[name].get("examples"), name


def test_media_symlinks_cannot_escape_the_media_folder(tmp_path: Path) -> None:
    repo = make_repo(tmp_path)
    outside = tmp_path / "secret.txt"
    outside.write_text("secret")
    (repo / "src" / "media" / "link.png").symlink_to(outside)
    assert client_for(repo).get("/media/link.png").status_code == 404


def test_note_search_limit_is_bounded(client: TestClient) -> None:
    assert client.get("/api/notes", params={"limit": 0}).status_code == 422
    assert client.get("/api/notes", params={"limit": 100000}).status_code == 422
    assert len(client.get("/api/notes", params={"limit": 2}).json()) == 2


def test_non_numeric_content_length_is_a_client_error(client: TestClient) -> None:
    response = client.post(
        "/api/query",
        content=b"{}",
        headers={"Content-Length": "abc", "Content-Type": "application/json"},
    )
    assert response.status_code == 400
    assert error_codes(response) == ["bad_request"]


def test_serve_stops_cleanly_with_an_open_event_stream(tmp_path: Path) -> None:
    repo = make_repo(tmp_path)
    port = free_port()
    process = subprocess.Popen(
        [
            sys.executable,
            str(ROOT / "main.py"),
            "serve",
            "--no-ui",
            "--port",
            str(port),
            "--repo",
            str(repo),
        ],
        cwd=ROOT,
        stderr=subprocess.PIPE,
        text=True,
    )
    stream = None
    try:
        url = f"http://127.0.0.1:{port}/api/events"
        for _ in range(100):
            try:
                stream = urllib.request.urlopen(url, timeout=2)
                break
            except (urllib.error.URLError, ConnectionError):
                time.sleep(0.1)
        assert stream is not None
        assert stream.readline().startswith(b"data:")
        process.send_signal(signal.SIGINT)
        _, log = process.communicate(timeout=15)
        assert "Application shutdown complete" in log
        assert "ERROR" not in log
        assert "Traceback" not in log
    finally:
        if stream is not None:
            stream.close()
        if process.poll() is None:
            process.kill()


def test_changeset_error_carries_the_guid_of_the_note(client: TestClient) -> None:
    response = client.post(
        "/api/changesets",
        json={
            "ops": [
                {
                    "op": "set_relation",
                    "source": {"guid": "p1"},
                    "target": {"guid": "p1"},
                    "description": "",
                    "important": True,
                    "reverse_description": "x",
                },
                {
                    "op": "set_relation",
                    "source": {"guid": "p1"},
                    "target": {"guid": "q1"},
                    "description": "",
                },
            ]
        },
    )
    assert [e.get("guid") for e in response.json()["errors"]] == [None, "q1"]
