import argparse
import json
import os
import secrets
import shutil
import string
import subprocess
import sys
import tempfile
import threading
from collections.abc import Mapping
from contextlib import suppress
from dataclasses import dataclass, field
from pathlib import Path
from types import FrameType
from urllib.parse import urlparse

import uvicorn
from fastapi import FastAPI

from uh.api import build_api
from uh.auth import Hosting, github_fetcher
from uh.digest import QUIET_SECONDS, Digest
from uh.drafts import Drafts
from uh.feedback import Feedback
from uh.mail import PORTS, Mailer, MailSettings
from uh.publish import Publisher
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


GUID_CHARS = string.ascii_letters + string.digits + "!#$%&()*+,-./:;<=>?@[]^_`{|}~"


def new_anki_guid() -> str:
    """A random 64-bit number in the characters that Anki uses for its GUIDs."""
    number, out = secrets.randbits(64), ""
    while number or not out:
        number, digit = divmod(number, len(GUID_CHARS))
        out = GUID_CHARS[digit] + out
    return out


def create_store(repo_dir: Path) -> Store:
    return Store(repo_dir, new_anki_guid)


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


def ensure_dependencies(web_dir: Path) -> None:
    if dependencies_outdated(web_dir):
        run_npm(web_dir, "ci")


def ensure_ui_built(web_dir: Path) -> None:
    ensure_dependencies(web_dir)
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


class Server(uvicorn.Server):
    """Ends the open event streams first; else a stop waits and then cancels them."""

    def __init__(self, app: FastAPI, host: str, port: int) -> None:
        super().__init__(
            uvicorn.Config(
                app, host=host, port=port, timeout_graceful_shutdown=GRACE_SECONDS
            )
        )
        self.stopping: threading.Event = app.state.stopping

    def handle_exit(self, sig: int, frame: FrameType | None) -> None:
        self.stopping.set()
        super().handle_exit(sig, frame)

    def serve_until_stopped(self) -> None:
        with suppress(KeyboardInterrupt):
            self.run()


def serve(argv: list[str]) -> None:
    config = parse_serve_args(argv)
    if config.ui:
        ensure_ui_built(config.repo / "web")
    app = create_app(config.repo, config.port, config.ui)
    Server(app, HOST, config.port).serve_until_stopped()


HOSTED_CLONE = "/data/repo"
MIN_SECRET = 32
UPSTREAM_CHECK_SECONDS = 300
STOP_SECONDS = 30


@dataclass(frozen=True)
class HostedConfig:
    hosting: Hosting
    clone: Path
    remote: str
    branch: str
    upstream: str
    token: str = field(repr=False)
    bind: str
    port: int
    database: Path
    mail: MailSettings | None = None
    mail_wait: float = QUIET_SECONDS


def mail_settings(env: Mapping[str, str]) -> MailSettings | None:
    host = env.get("UH_SMTP_HOST", "")
    if not host:
        return None

    def need(name: str) -> str:
        return env.get(name) or sys.exit(f"{name} is not set: UH_SMTP_HOST needs it")

    security = env.get("UH_SMTP_SECURITY") or "starttls"
    if security not in PORTS:
        sys.exit(f"UH_SMTP_SECURITY must be one of: {', '.join(PORTS)}")
    user = env.get("UH_SMTP_USER", "")
    if user and security == "none":
        sys.exit("UH_SMTP_USER: a password is never sent without encryption")
    to = (a.strip() for a in need("UH_MAIL_TO").split(","))
    return MailSettings(
        host=host,
        port=int(env.get("UH_SMTP_PORT") or PORTS[security]),
        security=security,
        sender=need("UH_MAIL_FROM"),
        to=tuple(a for a in to if a),
        user=user,
        password=need("UH_SMTP_PASSWORD") if user else "",
    )


def hosted_config(env: Mapping[str, str]) -> HostedConfig:
    def need(name: str, why: str) -> str:
        return env.get(name) or sys.exit(f"{name} is not set: {why}")

    public_url = need("UH_PUBLIC_URL", "the address of the site").rstrip("/")
    parts = urlparse(public_url)
    if parts.scheme not in ("http", "https") or not parts.netloc or parts.path:
        sys.exit("UH_PUBLIC_URL must look like https://history.example.org")
    client_id = env.get("UH_GITHUB_CLIENT_ID", "")
    client_secret = session_secret = ""
    if client_id:
        client_secret = need("UH_GITHUB_CLIENT_SECRET", "login needs it")
        session_secret = need("UH_SESSION_SECRET", "login needs it")
        if len(session_secret) < MIN_SECRET:
            sys.exit(f"UH_SESSION_SECRET needs at least {MIN_SECRET} characters")
    editors = (e.strip().lower() for e in env.get("UH_EDITORS", "").split(","))
    branch = env.get("UH_GIT_BRANCH") or "web-edits"
    upstream = env.get("UH_GIT_UPSTREAM") or "main"
    if branch == upstream:
        sys.exit("UH_GIT_BRANCH must not be the upstream branch: edits need a review")
    operator = env.get("UH_PRIVACY_NAME", "")
    contact = ""
    if operator:
        contact = need("UH_PRIVACY_CONTACT", "the privacy notice needs it")
    clone = Path(env.get("UH_CLONE_DIR") or HOSTED_CLONE)
    return HostedConfig(
        hosting=Hosting(
            public_url=public_url,
            session_secret=session_secret or secrets.token_urlsafe(MIN_SECRET),
            client_id=client_id,
            editors=frozenset(e for e in editors if e),
            fetch_user=github_fetcher(client_id, client_secret),
            operator=operator,
            contact=contact,
        ),
        clone=clone,
        remote=need("UH_GIT_REMOTE", "the repository with the data"),
        branch=branch,
        upstream=upstream,
        token=env.get("UH_GIT_TOKEN", ""),
        bind=env.get("UH_BIND") or "0.0.0.0",
        port=int(env.get("UH_PORT") or DEFAULT_PORT),
        database=clone.parent / "feedback.sqlite",
        mail=mail_settings(env),
        mail_wait=60 * float(env.get("UH_MAIL_WAIT_MINUTES") or QUIET_SECONDS / 60),
    )


def serve_hosted() -> None:
    config = hosted_config(os.environ)
    publisher = Publisher(
        config.clone, config.remote, config.branch, config.upstream, config.token
    )
    publisher.prepare()
    store = create_store(config.clone)
    publisher.attach(store)
    ui_dir = REPO_DIR / "web" / "dist"
    feedback = Feedback(config.database) if config.hosting.operator else None
    drafts = Drafts(config.database, store)
    mailer = Mailer(config.mail) if config.mail else None
    app = build_api(
        store, config.port, ui_dir, config.hosting, publisher, feedback, drafts, mailer
    )
    worker = threading.Thread(
        target=publisher.run, args=(UPSTREAM_CHECK_SECONDS,), daemon=True
    )
    worker.start()
    if feedback:
        url = config.hosting.public_url
        digest = Digest(feedback, mailer, store, url, config.mail_wait)
        threading.Thread(target=digest.run, daemon=True).start()
    try:
        Server(app, config.bind, config.port).serve_until_stopped()
    finally:
        publisher.stop()
        worker.join(STOP_SECONDS)
