import json
import subprocess
from dataclasses import replace
from pathlib import Path
from typing import Any

import pytest
from fastapi.testclient import TestClient

import main
from tests.factories import cloze, dataset, make_repo, note_file, person, qa
from tests.test_changeset import fails, g, ok, same
from tests.test_drafts import Site, changes, publish
from tests.test_hosted import P1
from uh.app import create_app, create_store
from uh.changeset import Changeset, Result, apply
from uh.cli import translations_command
from uh.codec import LoadErrors, decode, encode, path_of, row_of
from uh.localize import localize
from uh.model import (
    LANGUAGES,
    Dataset,
    Language,
    Note,
    Relation,
    Translation,
    note_id,
    title_of,
)
from uh.validation import validate

PORT = 8765
ORIGIN = f"http://127.0.0.1:{PORT}"


def translated(note: Note, **texts: str) -> Note:
    german = replace(note.translations["de"], texts=texts)
    return replace(note, translations={**note.translations, "de": german})


def base() -> Dataset:
    return dataset(
        translated(person("p1", "Test Person A"), name="Testperson A"),
        person("p2", "Test Person B"),
        translated(cloze("c1"), text="Ein {{c1::b}}"),
        relations=(Relation("p1", "p2", "old", True, translations={"de": "alt"}),),
    )


def german(note: Note | None) -> Translation:
    assert note is not None
    return note.translations["de"]


def test_each_language_has_its_own_file_for_a_note() -> None:
    files = encode(base())
    assert "translations" not in files[path_of("p1")].decode()
    assert json.loads(files[path_of("p1", "de")]) == {
        "guid": "p1-de",
        "name": "Testperson A",
        "relations": {note_id("p2"): "alt"},
    }
    assert json.loads(files[path_of("p1", "es")]) == {"guid": "p1-es"}
    ds = decode(files)
    assert isinstance(ds, Dataset)
    assert encode(ds) == files
    assert ds.note("p1") == base().note("p1")


@pytest.mark.parametrize(
    ("value", "code"),
    [
        ({"guid": "g", "date_start": "1800"}, "unknown_field"),
        ({"guid": "g", "name": 1}, "bad_value"),
        (["Testperson"], "bad_value"),
        ({"guid": "g", "relations": "alt"}, "bad_value"),
        ({"guid": "g", "checked": {"date_start": "x"}}, "unknown_field"),
    ],
)
def test_a_wrong_translation_in_a_file_is_reported(value: object, code: str) -> None:
    files = encode(dataset(person("p1", "Test Person A")))
    files[path_of("p1", "de")] = json.dumps(value).encode()
    result = decode(files)
    assert isinstance(result, LoadErrors)
    assert [(e.file, e.code) for e in result.errors] == [(path_of("p1", "de"), code)]


def test_a_translation_needs_its_note_and_a_known_language() -> None:
    files = encode(dataset(person("p1", "Test Person A")))
    files[path_of("p9", "de")] = b'{"guid": "g"}'
    files["translations/xx/cDE.json"] = b'{"guid": "g"}'
    result = decode(files)
    assert isinstance(result, LoadErrors)
    assert {e.code for e in result.errors} == {"unknown_note", "unknown_language"}


def test_a_translation_of_a_deleted_relation_goes_with_the_next_write() -> None:
    files = encode(base())
    value = json.loads(files[path_of("p1")])
    del value["relations"]
    files[path_of("p1")] = json.dumps(value, indent=2).encode() + b"\n"
    ds = decode(files)
    assert isinstance(ds, Dataset)
    assert "relations" not in json.loads(encode(ds)[path_of("p1", "de")])


def test_a_deleted_note_takes_its_translations_away(tmp_path: Path) -> None:
    store = create_store(make_repo(tmp_path, base()))
    files = [
        tmp_path / "src" / "data" / path_of("c1", k) for k in (None, "de", "es", "pt")
    ]
    assert all(f.is_file() for f in files)
    ds = store.dataset
    op = {**update(ds, "c1"), "op": "delete_note"}
    result = store.write(Changeset.model_validate({"ops": [op]}))
    assert isinstance(result, Result)
    assert not any(f.exists() for f in files)


@pytest.mark.parametrize(
    ("note", "code"),
    [
        (translated(person("p1", "A"), name=" B"), "whitespace"),
        (translated(person("p1", "A"), known_for="<script>"), "bad_html"),
        (translated(cloze("c1"), text="Ein {{c2::b}}"), "cloze_differs"),
        (translated(cloze("c1"), text="Ein {{c1::b"), "bad_cloze"),
        (replace(person("p1", "A"), translations={}), "missing_guid"),
    ],
)
def test_translations_follow_the_rules_of_the_english_text(
    note: Note, code: str
) -> None:
    errors = validate(dataset(note), [])
    assert {e.code for e in errors} == {code}
    assert all(e.field.startswith("translations.") for e in errors)


def test_two_notes_cannot_have_the_same_translated_name_or_guid() -> None:
    a, b = (translated(person(x, x), name="Gleich") for x in ("p1", "p2"))
    assert {e.code for e in validate(dataset(a, b), [])} == {"duplicate_value"}
    c = replace(b, translations=a.translations)
    assert "duplicate_guid" in {e.code for e in validate(dataset(a, c), [])}


def test_a_new_note_gets_a_guid_for_each_language_that_never_changes() -> None:
    created = ok(
        base(),
        {
            "op": "create_note",
            "ref": "n",
            "type": "qa",
            "fields": {"question": "Why?", "answer": "So"},
            "tags": list(person("x", "x").tags),
            "translations": {"de": {"question": "Warum?"}},
        },
    )
    note = created.dataset.note(created.created["n"])
    assert note is not None
    made = {t.guid for t in note.translations.values()}
    assert len({note.guid, *made}) == 1 + len(LANGUAGES)
    assert german(note).texts == {"question": "Warum?"}


def only_spanish(**kw: Any) -> dict[str, Any]:
    return {
        "op": "create_note",
        "ref": "n",
        "type": "person",
        "fields": {"date_start": "1800"},
        "tags": list(person("x", "x").tags),
        "translations": {"es": {"name": "Persona Nueva", "known_for": "algo"}},
        **kw,
    }


def test_a_new_note_needs_a_name_in_one_language_only() -> None:
    result = ok(base(), only_spanish())
    guid = result.created["n"]
    note = result.dataset.note(guid)
    assert note is not None
    assert (note.name, title_of(note)) == ("", "Persona Nueva")
    assert encode(decode_all(result.dataset)) == encode(result.dataset)
    for language in (None, "de", "es", "pt"):
        shown = localize(result.dataset, language).note(guid)
        assert shown is not None
        assert (shown.name, shown.known_for) == ("Persona Nueva", "algo")
    without = only_spanish(translations={"es": {"known_for": "algo"}})
    assert [(e.field, e.code) for e in fails(base(), without).errors] == [
        ("name", "missing_name")
    ]


def test_a_cloze_in_one_language_is_checked_once() -> None:
    def new(text: str) -> dict[str, Any]:
        return only_spanish(
            type="cloze", fields={}, translations={"es": {"text": text}}
        )

    assert ok(base(), new("Un {{c1::b}}"))
    assert [e.field for e in fails(base(), new("Un texto")).errors] == [
        "translations.es.text"
    ]


def test_a_note_without_english_has_relations_and_a_picture_name() -> None:
    result = ok(
        base(),
        only_spanish(),
        {
            "op": "set_relation",
            "source": g("p1"),
            "target": {"ref": "n"},
            "description": "",
            "translations": {"es": "amigo"},
        },
        {"op": "set_picture", "note": {"ref": "n"}, "upload_id": "u.jpg"},
    )
    guid = result.created["n"]
    note = result.dataset.note(guid)
    assert note is not None
    assert note.picture == "uh_persona-nueva.jpg"
    relation = next(r for r in result.dataset.relations if r.target == guid)
    assert (relation.description, relation.translations) == ("", {"es": "amigo"})
    row = row_of(p1_of(localize(result.dataset, None)), localize(result.dataset, None))
    assert "Persona Nueva (1800): amigo" in row.values()


def decode_all(ds: Dataset) -> Dataset:
    out = decode(encode(ds))
    assert isinstance(out, Dataset)
    return out


def p1_of(ds: Dataset) -> Note:
    note = ds.note("p1")
    assert note is not None
    return note


def test_undo_of_an_english_text_keeps_the_text_that_was_there_before() -> None:
    before = ok(base(), only_spanish())
    guid, ds = before.created["n"], before.dataset
    english = ok(
        ds,
        update(ds, guid, fields={"name": "New Person"}),
        {
            "op": "set_relation",
            "source": g("p2"),
            "target": g("p1"),
            "description": "",
            "translations": {"es": "amigo"},
        },
    )
    undone = apply(english.dataset, english.inverse, lambda: "unused")
    assert isinstance(undone, Result)
    assert same(undone.dataset, ds)


def update(ds: Dataset, guid: str, **values: Any) -> dict[str, Any]:
    note = {"op": "update_note", "note": g(guid), "version": ds.version(guid)}
    return {**note, **values}


def test_an_update_changes_english_and_translation_together() -> None:
    ds = base()
    op = update(
        ds,
        "p1",
        fields={"known_for": "new"},
        translations={"de": {"known_for": "neu"}},
    )
    note = ok(ds, op).dataset.note("p1")
    assert german(note).texts == {"name": "Testperson A", "known_for": "neu"}
    assert german(note).guid == "p1-de"


def test_a_translation_goes_when_its_english_text_goes() -> None:
    ds = dataset(translated(person("p1", "A", notes="More"), notes="Mehr"))
    result = ok(ds, update(ds, "p1", fields={"notes": ""}))
    assert german(result.dataset.note("p1")).texts == {}


def test_the_translations_of_a_relation_go_with_its_english_text() -> None:
    op = {"op": "set_relation", "source": g("p1"), "target": g("p2")}
    cleared = ok(base(), {**op, "description": ""})
    assert cleared.dataset.relations[0].translations == {}
    undone = apply(cleared.dataset, cleared.inverse, lambda: "unused")
    assert isinstance(undone, Result)
    assert same(undone.dataset, base())


def test_only_texts_can_be_translated() -> None:
    ds = base()
    errors = fails(ds, update(ds, "p1", translations={"de": {"date_start": "1800"}}))
    assert [(e.field, e.code) for e in errors.errors] == [
        ("translations.de.date_start", "unknown_field")
    ]


def test_a_relation_keeps_its_translations_unless_given() -> None:
    op = {"op": "set_relation", "source": g("p1"), "target": g("p2")}
    kept = ok(base(), {**op, "description": "new"}).dataset.relations[0]
    assert (kept.description, kept.translations) == ("new", {"de": "alt"})
    both = {**op, "description": "new", "translations": {"de": "neu", "es": "nuevo"}}
    changed = ok(base(), both).dataset.relations[0]
    assert changed.translations == {"de": "neu", "es": "nuevo"}


def test_undo_restores_translations_marks_and_guids() -> None:
    ds = base()
    marked = ok(ds, update(ds, "p1", checked={"de": {"name": True}})).dataset
    ops: tuple[dict[str, Any], ...] = (
        {**update(marked, "p1"), "op": "delete_note", "force": True},
        update(marked, "p1", translations={"de": {"name": ""}}),
        update(marked, "p1", checked={"de": {"name": False}}),
        {
            "op": "set_relation",
            "source": g("p1"),
            "target": g("p2"),
            "description": "old",
            "translations": {"de": "neu"},
        },
    )
    for op in ops:
        result = ok(marked, op)
        undone = apply(result.dataset, result.inverse, lambda: "unused")
        assert isinstance(undone, Result)
        assert same(undone.dataset, marked)


class History:
    """A repo whose data files have a git history."""

    def __init__(self, tmp_path: Path) -> None:
        self.repo = make_repo(tmp_path, base())
        self.git("init", "--quiet")
        self.commit()

    def git(self, *args: str) -> None:
        identity = ["-c", "user.name=t", "-c", "user.email=t@localhost"]
        subprocess.run(["git", *identity, *args], cwd=self.repo, check=True)

    def commit(self) -> None:
        self.git("add", ".")
        self.git("commit", "--quiet", "--no-gpg-sign", "-m", "x")

    def change(self, old: str, new: str, language: Language | None = None) -> None:
        file = note_file(self.repo, "p1", language)
        text = file.read_text()
        assert old in text
        file.write_text(text.replace(old, new))
        self.commit()

    def client(self) -> TestClient:
        return TestClient(create_app(self.repo, PORT, ui=False), base_url=ORIGIN)

    def report(self) -> dict[str, Any]:
        body = self.client().get("/api/translations/de").json()
        assert isinstance(body, dict)
        return body

    def old(self) -> list[tuple[str, str | None]]:
        return [(i["field"], i["target_guid"]) for i in self.report()["old"]]


@pytest.fixture
def history(tmp_path: Path) -> History:
    return History(tmp_path)


def test_the_report_lists_missing_translations(history: History) -> None:
    report = history.report()
    assert report["old"] == []
    missing = {(i["guid"], i["field"]) for i in report["missing"]}
    assert missing == {("p1", "known_for"), ("p2", "name"), ("p2", "known_for")}
    assert report["total"] == 6


def test_a_translation_is_old_when_only_the_english_text_changed(
    history: History,
) -> None:
    history.change('"Test Person A"', '"Test Person X"')
    history.change('"old"', '"changed"')
    assert history.old() == [("name", None), ("relation", "p2")]
    history.change('"Testperson A"', '"Testperson X"', "de")
    history.change('"changed"', '"old"')
    assert history.old() == []


def test_a_checked_translation_is_current_until_the_next_change(
    history: History,
) -> None:
    history.change('"Test Person A"', '"Test Person X"')
    client = history.client()
    version = client.get(P1).json()["version"]
    body = {"version": version, "checked": {"de": {"name": True}}}
    headers = {"Origin": ORIGIN}
    assert client.patch(P1, json=body, headers=headers).status_code == 200
    assert client.get("/api/translations/de").json()["old"] == []
    history.commit()
    history.change('"Test Person X"', '"Test Person Y"')
    assert history.old() == [("name", None)]


def test_a_text_can_start_in_another_language(
    history: History, capsys: pytest.CaptureFixture[str]
) -> None:
    history.change('  "known_for": "known Test Person A",\n', "")
    history.change('"name"', '"known_for": "bekannt",\n  "name"', "de")
    argv = ["--repo", str(history.repo)]
    assert translations_command(argv, history.repo, create_store) == 0
    assert "1 text(s) without English" in capsys.readouterr().out
    history.change('"name"', '"known_for": "known",\n  "name"')
    assert history.old() == []
    history.change('"known_for": "known"', '"known_for": "famous"')
    assert history.old() == [("known_for", None)]


def test_an_edit_that_is_not_committed_counts_too(history: History) -> None:
    store = create_store(history.repo)
    ds = store.view()[1]
    client = history.client()
    body = update(ds, "p1", fields={"name": "Test Person X"})
    headers = {"Origin": ORIGIN}
    assert client.patch(P1, json=body, headers=headers).status_code == 200
    assert [i["field"] for i in client.get("/api/translations/de").json()["old"]] == [
        "name"
    ]


def test_the_command_reports_and_never_fails(
    history: History,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    history.change('"Test Person A"', '"Test Person X"')
    argv = ["main.py", "translations", "--repo", str(history.repo), "--list"]
    monkeypatch.setattr("sys.argv", argv)
    with pytest.raises(SystemExit) as done:
        main.translations()
    assert not done.value.code
    out = capsys.readouterr().out
    assert "de: 2 of 6 texts translated, 1 old, 3 missing" in out
    assert "old: Test Person X, name" in out


def test_a_folder_without_git_has_no_old_translations(tmp_path: Path) -> None:
    repo = make_repo(tmp_path, base())
    client = TestClient(create_app(repo, PORT, ui=False), base_url=ORIGIN)
    assert client.get("/api/translations/de").json()["old"] == []
    assert client.get("/api/translations/xx").status_code == 422


def test_auto_fix_adds_missing_guids(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    repo = make_repo(tmp_path, dataset(replace(qa("q1"), translations={})))
    argv = ["main.py", "validate", "--repo", str(repo)]
    monkeypatch.setattr("sys.argv", argv)
    with pytest.raises(SystemExit) as failed:
        main.validate()
    assert failed.value.code == 1
    monkeypatch.setattr("sys.argv", [*argv, "--auto-fix"])
    with pytest.raises(SystemExit) as fixed:
        main.validate()
    assert not fixed.value.code
    guids = {
        json.loads(note_file(repo, "q1", k).read_text())["guid"] for k in LANGUAGES
    }
    assert len(guids) == len(LANGUAGES)


def test_a_translation_is_a_change_of_a_draft(tmp_path: Path) -> None:
    site = Site(tmp_path)

    def patch(client: TestClient, **values: Any) -> None:
        body = {"version": client.get(P1).json()["version"], **values}
        assert client.patch(P1, json=body).status_code == 200

    patch(site.ann, translations={"de": {"known_for": "bekannt"}})
    patch(site.bob, fields={"known_for": "better"})
    assert [c["field"] for c in changes(site.ann)] == ["translations.de.known_for"]
    assert publish(site.bob).status_code == 200
    assert publish(site.ann).status_code == 200
    note = site.visitor.get(P1).json()
    assert note["known_for"] == "better"
    assert note["translations"]["de"]["texts"] == {"known_for": "bekannt"}


def test_a_new_note_in_a_draft_keeps_its_guids(tmp_path: Path) -> None:
    site = Site(tmp_path)
    body = {
        "type": "qa",
        "fields": {"question": "Why?", "answer": "So"},
        "tags": list(person("x", "x").tags),
        "translations": {"de": {"question": "Warum?"}},
        "ref": "n",
    }
    made = site.ann.post("/api/notes", json=body).json()["created"]["n"]
    path = f"/api/notes/{note_id(made)}"
    before = site.ann.get(path).json()["translations"]
    assert publish(site.ann).status_code == 200
    assert site.visitor.get(path).json()["translations"] == before
    assert before["de"]["texts"] == {"question": "Warum?"}


def test_a_reviewer_reads_a_new_note_in_its_language(tmp_path: Path) -> None:
    site = Site(tmp_path)
    body = {k: v for k, v in only_spanish().items() if k != "op"}
    assert site.ann.post("/api/notes", json=body).status_code == 200
    (change,) = changes(site.ann)
    assert change["note_title"] == "Persona Nueva"
    assert "Known for (es): algo" in change["new"]
    assert publish(site.ann).status_code == 200
    (hit,) = site.visitor.get("/api/notes", params={"q": "nueva"}).json()
    assert hit["title"] == "Persona Nueva"
