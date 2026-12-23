import argparse
import json
import os
import shutil
import subprocess
import sys
import tempfile
from dataclasses import dataclass
from pathlib import Path

import uvicorn
from brain_brew.utils import generate_anki_guid
from fastapi import FastAPI

from uh.api import build_api
from uh.store import Store

DEFAULT_PORT = 8765
HOST = "127.0.0.1"
GRACE_SECONDS = 2
REPO_DIR = Path(__file__).resolve().parent.parent


@dataclass(frozen=True)
class ServeConfig:
    port: int
    ui: bool
    repo: Path


def create_store(repo_dir: Path) -> Store:
    return Store(repo_dir, generate_anki_guid)


def create_app(repo_dir: Path, port: int, ui: bool) -> FastAPI:
    ui_dir = repo_dir / "web" / "dist" if ui else None
    return build_api(create_store(repo_dir), port, ui_dir)


def openapi_json() -> str:
    with tempfile.TemporaryDirectory() as empty_repo:
        app = create_app(Path(empty_repo), DEFAULT_PORT, ui=False)
    return json.dumps(app.openapi(), indent=2, ensure_ascii=False) + "\n"


UI_SOURCES = (
    "index.html",
    "package.json",
    "package-lock.json",
    "tsconfig.json",
    "vite.config.ts",
)


def ui_sources(web_dir: Path) -> list[Path]:
    extra = [web_dir / name for name in UI_SOURCES]
    return [p for p in [*(web_dir / "src").rglob("*"), *extra] if p.is_file()]


def run_npm(web_dir: Path, *args: str) -> None:
    npm = shutil.which("npm")
    if npm is None:
        sys.exit("npm not found: install Node, or start with --no-ui")
    if subprocess.run([npm, *args], cwd=web_dir, check=False).returncode != 0:
        sys.exit(f"npm {' '.join(args)} failed")


def dependencies_outdated(web_dir: Path) -> bool:
    installed = web_dir / "node_modules" / ".package-lock.json"
    lock = web_dir / "package-lock.json"
    if not installed.is_file():
        return True
    return lock.is_file() and lock.stat().st_mtime > installed.stat().st_mtime


def ensure_ui_built(web_dir: Path) -> None:
    if dependencies_outdated(web_dir):
        run_npm(web_dir, "ci")
    dist = web_dir / "dist" / "index.html"
    newest = max((p.stat().st_mtime for p in ui_sources(web_dir)), default=0.0)
    if not dist.is_file() or dist.stat().st_mtime < newest:
        run_npm(web_dir, "run", "build")


def parse_serve_args(argv: list[str]) -> ServeConfig:
    parser = argparse.ArgumentParser(prog="main.py serve")
    parser.add_argument(
        "--port", type=int, default=int(os.environ.get("UH_PORT", DEFAULT_PORT))
    )
    parser.add_argument("--no-ui", action="store_true")
    parser.add_argument("--repo", type=Path, default=REPO_DIR)
    args = parser.parse_args(argv)
    return ServeConfig(port=args.port, ui=not args.no_ui, repo=args.repo)


def serve(argv: list[str]) -> None:
    config = parse_serve_args(argv)
    if config.ui:
        ensure_ui_built(config.repo / "web")
    app = create_app(config.repo, config.port, config.ui)
    uvicorn.run(
        app, host=HOST, port=config.port, timeout_graceful_shutdown=GRACE_SECONDS
    )
