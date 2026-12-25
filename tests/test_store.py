import os
from pathlib import Path
from typing import Any

import pytest

from tests.factories import (
    PERIOD,
    REGION,
    dataset,
    make_repo,
    note_file,
    period,
)
from uh.app import create_store
from uh.changeset import Changeset, Errors, Result
from uh.store import MAX_UPLOAD_BYTES, FilesInvalidError, Store


def make_store(repo: Path) -> Store:
    counter = iter(range(1, 1000))
    return Store(repo, lambda: f"g{next(counter)}")


def changeset(*ops: dict[str, Any], dry_run: bool = False) -> Changeset:
    return Changeset.model_validate({"ops": list(ops), "dry_run": dry_run})


def update(store: Store, guid: str, **fields: str) -> dict[str, Any]:
    return {
        "op": "update_note",
        "note": {"guid": guid},
        "version": store.dataset.version(guid),
        "fields": fields,
    }


def write_ok(store: Store, *ops: dict[str, Any], dry_run: bool = False) -> Result:
    result = store.write(changeset(*ops, dry_run=dry_run))
    assert isinstance(result, Result), result
    return result


def snapshot(repo: Path) -> dict[str, bytes]:
    return {
        str(p.relative_to(repo)): p.read_bytes()
        for p in sorted(repo.rglob("*"))
        if p.is_file()
    }


def test_write_appears_in_the_file_and_untouched_files_keep_their_bytes(
    tmp_path: Path,
) -> None:
    repo = make_repo(tmp_path)
    question = note_file(repo, "q1")
    question.write_bytes(question.read_bytes().replace(b"  ", b" "))
    before = snapshot(repo)
    store = make_store(repo)
    write_ok(store, update(store, "p1", known_for="Changed fact"))
    after = snapshot(repo)
    path = str(note_file(repo, "p1").relative_to(repo))
    assert b"Changed fact" in after[path]
    assert {k for k in after if after[k] != before[k]} == {path}
    assert store.revision == 1


def test_a_note_has_its_file_as_long_as_it_exists(tmp_path: Path) -> None:
    repo = make_repo(tmp_path)
    store = make_store(repo)
    before = snapshot(repo / "src")
    deleted = write_ok(
        store,
        {
            "op": "delete_note",
            "note": {"guid": "p2"},
            "version": store.dataset.version("p2"),
            "force": True,
        },
    )
    assert not note_file(repo, "p2").exists()
    assert store.refresh() is False
    assert make_store(repo).dataset.note("p2") is None

    assert isinstance(store.write(deleted.inverse), Result)
    assert snapshot(repo / "src") == before
    assert store.refresh() is False


def test_a_file_that_somebody_adds_or_removes_is_noticed(tmp_path: Path) -> None:
    repo = make_repo(tmp_path)
    store = make_store(repo)
    note_file(repo, "q2").write_bytes(note_file(repo, "q1").read_bytes())
    assert store.refresh() is True
    assert store.dataset.note("q2") is not None
    note_file(repo, "q2").unlink()
    assert store.refresh() is True
    assert store.dataset.note("q2") is None


def test_external_edit_is_reloaded(tmp_path: Path) -> None:
    repo = make_repo(tmp_path)
    store = make_store(repo)
    assert store.refresh() is False
    path = note_file(repo, "p1")
    path.write_bytes(path.read_bytes().replace(b"known Test Person A", b"external"))
    assert store.refresh() is True
    note = store.dataset.note("p1")
    assert note is not None
    assert note.known_for == "external"
    assert store.revision == 1


def test_invalid_file_blocks_writes_and_recovers(tmp_path: Path) -> None:
    repo = make_repo(tmp_path)
    store = make_store(repo)
    path = note_file(repo, "p1")
    good = path.read_bytes()
    path.write_bytes(good.replace(b'"known_for"', b'"known_four"'))
    store.refresh()
    assert {e.code for e in store.file_errors} == {"unknown_field"}
    assert store.dataset.note("p1") is not None
    with pytest.raises(FilesInvalidError):
        store.write(
            changeset(
                {
                    "op": "delete_relation",
                    "source": {"guid": "p1"},
                    "target": {"guid": "p2"},
                }
            )
        )
    path.write_bytes(good)
    store.refresh()
    assert store.file_errors == ()
    write_ok(
        store,
        {"op": "delete_relation", "source": {"guid": "p1"}, "target": {"guid": "p2"}},
    )


def test_stale_version_is_refused_and_nothing_is_written(tmp_path: Path) -> None:
    repo = make_repo(tmp_path)
    store = make_store(repo)
    before = snapshot(repo)
    op = {**update(store, "p1", notes="x"), "version": "stale"}
    result = store.write(changeset(op))
    assert isinstance(result, Errors)
    assert [e.code for e in result.errors] == ["version_conflict"]
    assert snapshot(repo) == before


def test_failed_changeset_writes_nothing(tmp_path: Path) -> None:
    repo = make_repo(tmp_path)
    store = make_store(repo)
    before = snapshot(repo)
    result = store.write(
        changeset(
            update(store, "p1", notes="x"),
            {"op": "remove_picture", "note": {"guid": "nope"}},
        )
    )
    assert isinstance(result, Errors)
    assert snapshot(repo) == before


def test_dry_run_writes_nothing(tmp_path: Path) -> None:
    repo = make_repo(tmp_path)
    store = make_store(repo)
    upload = store.save_upload("a.png", b"pic")
    before = snapshot(repo)
    result = write_ok(
        store,
        update(store, "p1", notes="x"),
        {"op": "set_picture", "note": {"guid": "p1"}, "upload_id": upload},
        dry_run=True,
    )
    assert result.dry_run
    assert snapshot(repo) == before
    assert store.revision == 0
    note = store.dataset.note("p1")
    assert note is not None
    assert note.notes == ""


def test_missing_upload_is_an_error(tmp_path: Path) -> None:
    store = make_store(make_repo(tmp_path))
    result = store.write(
        changeset(
            {"op": "set_picture", "note": {"guid": "p1"}, "upload_id": "nope.png"}
        )
    )
    assert isinstance(result, Errors)
    assert [(e.op, e.code) for e in result.errors] == [(0, "unknown_upload")]


def test_save_upload_accepts_only_images(tmp_path: Path) -> None:
    store = make_store(make_repo(tmp_path))
    with pytest.raises(ValueError, match="png"):
        store.save_upload("x.exe", b"")


def media(repo: Path) -> dict[str, bytes]:
    return {p.name: p.read_bytes() for p in (repo / "src" / "media").iterdir()}


def uploads(repo: Path) -> dict[str, bytes]:
    folder = repo / ".cache" / "uploads"
    return {p.name: p.read_bytes() for p in folder.iterdir()} if folder.exists() else {}


def test_picture_write_replace_rename_and_delete(tmp_path: Path) -> None:
    repo = make_repo(tmp_path)
    store = make_store(repo)
    first = store.save_upload("a.png", b"one")
    write_ok(store, {"op": "set_picture", "note": {"guid": "p1"}, "upload_id": first})
    assert media(repo) == {"uh_test-person-a.png": b"one"}
    assert uploads(repo) == {}

    second = store.save_upload("b.jpg", b"two")
    replaced = write_ok(
        store, {"op": "set_picture", "note": {"guid": "p1"}, "upload_id": second}
    )
    assert media(repo) == {"uh_test-person-a.jpg": b"two"}
    (kept,) = [m.keep_as for m in replaced.media if m.kind == "delete"]
    assert uploads(repo) == {kept: b"one"}

    write_ok(store, update(store, "p1", name="Renamed Person"))
    assert media(repo) == {"uh_renamed-person.jpg": b"two"}

    write_ok(
        store,
        {
            "op": "delete_note",
            "note": {"guid": "p1"},
            "version": store.dataset.version("p1"),
            "force": True,
        },
    )
    assert media(repo) == {}
    assert sorted(uploads(repo).values()) == [b"one", b"two"]


def test_an_event_has_a_picture_too(tmp_path: Path) -> None:
    repo = make_repo(tmp_path)
    store = make_store(repo)
    write_ok(store, update(store, "e1", name="Release of <i>A Test</i>"))
    upload = store.save_upload("a.png", b"one")
    write_ok(store, {"op": "set_picture", "note": {"guid": "e1"}, "upload_id": upload})
    assert media(repo) == {"uh_release-of-a-test.png": b"one"}
    note = make_store(repo).dataset.note("e1")
    assert note is not None
    assert note.picture == "uh_release-of-a-test.png"


def test_inverse_restores_a_deleted_picture_from_the_kept_file(tmp_path: Path) -> None:
    repo = make_repo(tmp_path)
    store = make_store(repo)
    upload = store.save_upload("a.png", b"original")
    write_ok(store, {"op": "set_picture", "note": {"guid": "p1"}, "upload_id": upload})
    before = snapshot(repo / "src")
    deleted = write_ok(
        store,
        {
            "op": "delete_note",
            "note": {"guid": "p1"},
            "version": store.dataset.version("p1"),
            "force": True,
        },
    )
    assert media(repo) == {}
    undone = store.write(deleted.inverse)
    assert isinstance(undone, Result)
    assert snapshot(repo / "src") == before


def test_overwriting_a_picture_with_the_same_name_keeps_the_old_file(
    tmp_path: Path,
) -> None:
    repo = make_repo(tmp_path)
    store = make_store(repo)
    write_ok(
        store,
        {
            "op": "set_picture",
            "note": {"guid": "p1"},
            "upload_id": store.save_upload("a.png", b"old"),
        },
    )
    result = write_ok(
        store,
        {
            "op": "set_picture",
            "note": {"guid": "p1"},
            "upload_id": store.save_upload("b.png", b"new"),
        },
    )
    assert media(repo) == {"uh_test-person-a.png": b"new"}
    (write,) = result.media
    assert uploads(repo) == {write.keep_as: b"old"}


def test_write_uses_files_changed_outside_since_the_last_refresh(
    tmp_path: Path,
) -> None:
    repo = make_repo(tmp_path)
    store = make_store(repo)
    path = note_file(repo, "p2")
    path.write_bytes(path.read_bytes().replace(b"Test Person B", b"Test Person C"))
    stat = path.stat()
    os.utime(path, ns=(stat.st_atime_ns, stat.st_mtime_ns + 10**9))
    write_ok(store, update(store, "p1", notes="x"))
    assert b"Test Person C" in path.read_bytes()


def test_app_builds_a_store_with_anki_guids(tmp_path: Path) -> None:
    store = create_store(make_repo(tmp_path))
    result = write_ok(
        store,
        {
            "op": "create_note",
            "ref": "n",
            "type": "qa",
            "fields": {"question": "Q2?", "answer": "A"},
            "tags": [PERIOD, REGION],
        },
    )
    guid = result.created["n"]
    assert len(guid) >= 8
    assert guid not in ("p1", "p2", "e1", "q1")


def test_swapping_names_swaps_the_picture_files_without_loss(tmp_path: Path) -> None:
    repo = make_repo(tmp_path)
    store = make_store(repo)
    for guid, data in (("p1", b"one"), ("p2", b"two")):
        upload = store.save_upload("x.png", data)
        write_ok(
            store, {"op": "set_picture", "note": {"guid": guid}, "upload_id": upload}
        )
    write_ok(
        store,
        update(store, "p1", name="Test Person B"),
        update(store, "p2", name="Test Person A"),
    )
    assert media(repo) == {
        "uh_test-person-b.png": b"one",
        "uh_test-person-a.png": b"two",
    }


def test_rename_onto_an_existing_unreferenced_file_is_refused(tmp_path: Path) -> None:
    repo = make_repo(tmp_path)
    store = make_store(repo)
    upload = store.save_upload("x.png", b"one")
    write_ok(store, {"op": "set_picture", "note": {"guid": "p1"}, "upload_id": upload})
    (repo / "src" / "media" / "uh_other.png").write_bytes(b"orphan")
    result = store.write(changeset(update(store, "p1", name="Other")))
    assert isinstance(result, Errors)
    assert [e.code for e in result.errors] == ["media_conflict"]
    assert media(repo)["uh_other.png"] == b"orphan"


def test_failure_while_writing_leaves_no_temp_files_and_keeps_the_upload(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    repo = make_repo(tmp_path)
    store = make_store(repo)
    upload = store.save_upload("x.png", b"one")
    before = snapshot(repo)

    def failing_replace(src: Any, dst: Any) -> None:
        if str(dst).endswith(".json"):
            raise OSError("disk full")
        real_replace(src, dst)

    real_replace = os.replace
    monkeypatch.setattr("uh.store.os.replace", failing_replace)
    with pytest.raises(OSError, match="disk full"):
        write_ok(
            store,
            update(store, "p1", notes="x"),
            {"op": "set_picture", "note": {"guid": "p1"}, "upload_id": upload},
        )
    assert snapshot(repo) == before
    assert store.revision == 0


def test_external_edit_during_a_write_is_still_noticed(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    repo = make_repo(tmp_path)
    store = make_store(repo)
    qa_file = note_file(repo, "q1")
    original_commit = Store._commit

    def racing_commit(self: Store, result: Result) -> None:
        qa_file.write_bytes(qa_file.read_bytes().replace(b"Q?", b"Edited?"))
        original_commit(self, result)

    monkeypatch.setattr(Store, "_commit", racing_commit)
    write_ok(store, update(store, "p1", notes="x"))
    assert store.refresh() is True
    note = store.dataset.note("q1")
    assert note is not None
    assert note.question == "Edited?"


def test_uploads_have_a_size_limit(tmp_path: Path) -> None:
    store = make_store(make_repo(tmp_path))
    with pytest.raises(ValueError, match="too large"):
        store.save_upload("x.png", bytes(MAX_UPLOAD_BYTES + 1))


def test_upload_ids_with_path_parts_are_unknown(tmp_path: Path) -> None:
    repo = make_repo(tmp_path)
    store = make_store(repo)
    (repo / ".cache").mkdir()
    (repo / ".cache" / "x.png").write_bytes(b"secret")
    result = store.write(
        changeset(
            {"op": "set_picture", "note": {"guid": "p1"}, "upload_id": "../x.png"}
        )
    )
    assert isinstance(result, Errors)
    assert [e.code for e in result.errors] == ["unknown_upload"]


def test_index_follows_loads_and_writes(tmp_path: Path) -> None:
    repo = make_repo(tmp_path)
    store = make_store(repo)
    names = "SELECT name FROM note WHERE guid = 'p1'"
    assert store.index.query(names).rows == [("Test Person A",)]
    write_ok(store, update(store, "p1", name="Renamed"))
    assert store.index.query(names).rows == [("Renamed",)]
    path = note_file(repo, "p1")
    path.write_bytes(path.read_bytes().replace(b"Renamed", b"External"))
    store.refresh()
    assert store.index.query(names).rows == [("External",)]


def test_a_period_can_have_a_picture(tmp_path: Path) -> None:
    repo = make_repo(tmp_path, dataset(period("t1", "Test Era")))
    store = make_store(repo)
    upload = store.save_upload("a.png", b"img")
    write_ok(store, {"op": "set_picture", "note": {"guid": "t1"}, "upload_id": upload})
    assert media(repo) == {"uh_test-era.png": b"img"}
    assert store.dataset.note("t1") == period(
        "t1", "Test Era", picture="uh_test-era.png"
    )


def test_picture_errors_alt_and_versions(tmp_path: Path) -> None:
    repo = make_repo(tmp_path)
    store = make_store(repo)
    upload = store.save_upload("a.png", b"img")
    on_card = store.write(
        changeset({"op": "set_picture", "note": {"guid": "q1"}, "upload_id": upload})
    )
    assert isinstance(on_card, Errors)
    assert [e.code for e in on_card.errors] == ["bad_picture_target"]
    assert media(repo) == {}
    assert uploads(repo) == {upload: b"img"}

    before = store.dataset.version("p1")
    result = write_ok(
        store,
        {
            "op": "set_picture",
            "note": {"guid": "p1"},
            "upload_id": upload,
            "alt": 'Say "hi" & <go>',
        },
    )
    assert result.versions["p1"] != before
    note = make_store(repo).dataset.note("p1")
    assert note is not None
    assert note.picture_alt == 'Say "hi" & <go>'
    stale = store.write(
        changeset(
            {
                "op": "update_note",
                "note": {"guid": "p1"},
                "version": before,
                "fields": {"known_for": "late"},
            }
        )
    )
    assert isinstance(stale, Errors)
    assert [e.code for e in stale.errors] == ["version_conflict"]
