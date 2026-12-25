import json
import os
import stat
from pathlib import Path

import pytest

from tools.check_web import check_web
from uh.app import ensure_ui_built, openapi_json

ROOT = Path(__file__).resolve().parent.parent


@pytest.fixture
def npm_log(monkeypatch: pytest.MonkeyPatch, tmp_path: Path) -> Path:
    bin_dir = tmp_path / "bin"
    bin_dir.mkdir()
    log = tmp_path / "npm.log"
    npm = bin_dir / "npm"
    npm.write_text(
        f'#!/bin/sh\necho "$@" >> {log}\n'
        'if [ "$1" = ci ]; then mkdir -p node_modules; '
        "touch node_modules/.package-lock.json; "
        "else mkdir -p dist; touch dist/index.html; fi\n"
    )
    npm.chmod(npm.stat().st_mode | stat.S_IEXEC)
    monkeypatch.setenv("PATH", f"{bin_dir}{os.pathsep}{os.environ['PATH']}")
    return log


def make_web(tmp_path: Path) -> Path:
    web = tmp_path / "web"
    (web / "src").mkdir(parents=True)
    (web / "src" / "main.tsx").write_text("export {};\n")
    (web / "package.json").write_text("{}\n")
    return web


def test_committed_openapi_is_current() -> None:
    committed = (ROOT / "web" / "openapi.json").read_text(encoding="utf-8")

    assert committed == openapi_json()
    assert "/api/snapshot" in json.loads(committed)["paths"]


def test_ui_is_installed_and_built_when_missing(npm_log: Path, tmp_path: Path) -> None:
    web = make_web(tmp_path)

    ensure_ui_built(web)

    assert npm_log.read_text().splitlines() == ["ci", "run build"]


def test_ui_is_built_again_only_when_sources_are_newer(
    npm_log: Path, tmp_path: Path
) -> None:
    web = make_web(tmp_path)
    ensure_ui_built(web)
    npm_log.unlink()

    ensure_ui_built(web)
    assert not npm_log.exists()

    source = web / "src" / "main.tsx"
    newer = (web / "dist" / "index.html").stat().st_mtime + 10
    os.utime(source, (newer, newer))
    ensure_ui_built(web)
    assert npm_log.read_text().splitlines() == ["run build"]


def test_dependencies_are_installed_again_when_the_lock_file_is_newer(
    npm_log: Path, tmp_path: Path
) -> None:
    web = make_web(tmp_path)
    ensure_ui_built(web)
    npm_log.unlink()
    installed = web / "node_modules" / ".package-lock.json"
    newer = installed.stat().st_mtime + 10
    (web / "package-lock.json").write_text("{}\n")
    os.utime(web / "package-lock.json", (newer, newer))

    ensure_ui_built(web)

    assert npm_log.read_text().splitlines()[0] == "ci"


def test_web_check_installs_only_after_a_change_of_the_lock_file(
    npm_log: Path, tmp_path: Path
) -> None:
    web = make_web(tmp_path)
    lock = web / "package-lock.json"
    lock.write_text("{}")

    check_web(web)
    assert npm_log.read_text().splitlines() == ["ci", "run check"]

    npm_log.unlink()
    check_web(web)
    assert npm_log.read_text().splitlines() == ["run check"]

    npm_log.unlink()
    later = lock.stat().st_mtime + 60
    os.utime(lock, (later, later))
    check_web(web)
    assert npm_log.read_text().splitlines() == ["ci", "run check"]
