import argparse
import os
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
    app = create_app(config.repo, config.port, config.ui)
    uvicorn.run(
        app, host=HOST, port=config.port, timeout_graceful_shutdown=GRACE_SECONDS
    )
