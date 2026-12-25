from dataclasses import replace
from pathlib import Path

import pytest

import main
from tests import factories
from tests.factories import PERIOD, REGION, cloze, dataset, note_file, person, qa
from uh.model import Dataset, Relation


def make_repo(
    tmp_path: Path, media: tuple[str, ...] = (), ds: Dataset | None = None
) -> Path:
    factories.make_repo(
        tmp_path, ds or dataset(person("p1", "Test Person A"), qa("q1"))
    )
    for name in media:
        (tmp_path / "src" / "media" / name).write_bytes(b"x")
    return tmp_path


def run_validate(repo: Path, monkeypatch: pytest.MonkeyPatch, *extra: str) -> int:
    monkeypatch.setattr(
        "sys.argv", ["main.py", "validate", "--repo", str(repo), *extra]
    )
    with pytest.raises(SystemExit) as info:
        main.validate()
    return int(info.value.code or 0)


def test_valid_repo_passes(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    assert run_validate(make_repo(tmp_path), monkeypatch) == 0
    assert "no validation errors" in capsys.readouterr().out.lower()


def test_real_data_passes(monkeypatch: pytest.MonkeyPatch) -> None:
    assert run_validate(Path(__file__).resolve().parent.parent, monkeypatch) == 0


def test_rule_violation_fails_and_is_named(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    repo = make_repo(tmp_path, media=("uh_unused.png",))
    assert run_validate(repo, monkeypatch) == 1
    assert "image_unreferenced" in capsys.readouterr().out


def test_non_canonical_file_fails_then_auto_fix_rewrites_it(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    repo = make_repo(tmp_path)
    qa_file = note_file(repo, "q1")
    canonical = qa_file.read_bytes()
    qa_file.write_bytes(canonical.replace(b"  ", b" "))
    assert run_validate(repo, monkeypatch) == 1
    assert run_validate(repo, monkeypatch, "--auto-fix") == 0
    assert qa_file.read_bytes() == canonical


def test_auto_fix_renames_image_files(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    ds = dataset(person("p1", "Test Person A", picture="old.png"))
    repo = make_repo(tmp_path, media=("old.png",), ds=ds)
    assert run_validate(repo, monkeypatch, "--auto-fix") == 0
    assert (repo / "src" / "media" / "uh_test-person-a.png").exists()
    assert not (repo / "src" / "media" / "old.png").exists()
    assert b"uh_test-person-a.png" in note_file(repo, "p1").read_bytes()


def test_load_error_fails(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    repo = make_repo(tmp_path)
    (repo / "src" / "data" / "tags.json").unlink()
    assert run_validate(repo, monkeypatch) == 1
    assert "missing_file" in capsys.readouterr().out


RULE_CASES = [
    ("invalid_date", dataset(person("p1", "A", date_start="soon")), ()),
    ("whitespace", dataset(person("p1", "A", notes=" x")), ()),
    ("missing_region_tag", dataset(replace(person("p1", "A"), tags=(PERIOD,))), ()),
    ("missing_period_tag", dataset(replace(person("p1", "A"), tags=(REGION,))), ()),
    (
        "unknown_tag",
        dataset(replace(person("p1", "A"), tags=(PERIOD, REGION, "X"))),
        (),
    ),
    ("bad_cloze", dataset(cloze("c1", "no deletion")), ()),
    ("duplicate_value", dataset(person("p1", "A"), person("p2", "A")), ()),
    (
        "self_relation",
        dataset(person("p1", "A"), relations=(Relation("p1", "p1", "", False),)),
        (),
    ),
    ("image_missing", dataset(person("p1", "A", picture="uh_a.png")), ()),
    ("image_name", dataset(person("p1", "A", picture="x.png")), ("x.png",)),
    ("image_unreferenced", dataset(person("p1", "A")), ("uh_z.png",)),
]


@pytest.mark.parametrize(
    ("code", "ds", "media"), RULE_CASES, ids=[c[0] for c in RULE_CASES]
)
def test_each_rule_fails_through_the_command(
    code: str,
    ds: Dataset,
    media: tuple[str, ...],
    tmp_path: Path,
    monkeypatch: pytest.MonkeyPatch,
    capsys: pytest.CaptureFixture[str],
) -> None:
    repo = make_repo(tmp_path, media=media, ds=ds)
    assert run_validate(repo, monkeypatch) == 1
    assert f"[{code}]" in capsys.readouterr().out


def test_valid_repo_with_picture_passes(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    ds = dataset(person("p1", "Test Person A", picture="uh_test-person-a.png"))
    repo = make_repo(tmp_path, media=("uh_test-person-a.png",), ds=ds)
    assert run_validate(repo, monkeypatch) == 0
