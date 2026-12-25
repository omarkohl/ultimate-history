"""Run the Playwright tests against a server on a temp copy of the repo."""

import json
import os
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import urllib.request
from base64 import b64encode
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import IO

from itsdangerous import TimestampSigner

from uh.app import ensure_ui_built

ROOT = Path(__file__).resolve().parent.parent
SKIP = shutil.ignore_patterns(
    ".git",
    ".jj",
    ".env",
    ".venv",
    ".cache",
    ".claude",
    ".mypy_cache",
    ".ruff_cache",
    ".pytest_cache",
    ".coverage",
    "__pycache__",
    "node_modules",
    "coverage",
    "test-results",
)
STOP_SECONDS = 15
SHARDS = 3
EDITOR = "e2e-editor"
SESSION_SECRET = "only-for-the-tests-" * 2


def free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return int(s.getsockname()[1])


def wait_until_up(url: str, server: subprocess.Popen[bytes]) -> None:
    for _ in range(300):
        if server.poll() is not None:
            sys.exit("e2e: the server stopped")
        try:
            urllib.request.urlopen(f"{url}/api/status", timeout=1).close()
            return
        except OSError:
            time.sleep(0.2)
    sys.exit("e2e: the server did not start")


def start(
    repo: Path, log: Path, args: list[str], env: dict[str, str]
) -> subprocess.Popen[bytes]:
    with log.open("wb") as out:
        return subprocess.Popen(
            [sys.executable, "main.py", *args],
            cwd=repo,
            env={**os.environ, **env},
            stdout=out,
            stderr=subprocess.STDOUT,
        )


def stop(server: subprocess.Popen[bytes]) -> None:
    server.terminate()
    try:
        server.wait(timeout=STOP_SECONDS)
    except subprocess.TimeoutExpired:
        server.kill()


def cookie_of(login: str, number: int) -> str:
    """The cookie of a signed-in user: a test cannot sign in with GitHub."""
    session = json.dumps({"user": {"login": login, "id": number}}).encode()
    return TimestampSigner(SESSION_SECRET).sign(b64encode(session)).decode()


def make_remote(repo: Path) -> None:
    """The hosted server clones the data, so it needs a commit to clone."""
    user = ["-c", "user.name=e2e", "-c", "user.email=e2e@localhost"]
    for args in (
        ["init", "--quiet", "--initial-branch=main"],
        ["add", "src"],
        [*user, "commit", "--quiet", "--no-gpg-sign", "--message=start"],
    ):
        subprocess.run(["git", *args], cwd=repo, check=True)


def run_suite(args: list[str], stdout: IO[bytes] | None = None) -> int:
    """Run Playwright against servers on their own copy of the repo."""
    web = ROOT / "web"
    with tempfile.TemporaryDirectory(prefix="uh-e2e-") as tmp:
        repo = Path(tmp) / "repo"
        shutil.copytree(ROOT, repo, ignore=SKIP)
        (repo / "web" / "node_modules").symlink_to(web / "node_modules")
        make_remote(repo)
        port, hosted_port = free_port(), free_port()
        url, hosted_url = (f"http://127.0.0.1:{p}" for p in (port, hosted_port))
        logs = [Path(tmp) / "server.log", Path(tmp) / "hosted.log"]
        hosted_env = {
            "UH_PUBLIC_URL": hosted_url,
            "UH_GIT_REMOTE": str(repo),
            "UH_CLONE_DIR": str(Path(tmp) / "clone"),
            "UH_BIND": "127.0.0.1",
            "UH_GITHUB_CLIENT_ID": "e2e",
            "UH_GITHUB_CLIENT_SECRET": "e2e",
            "UH_SESSION_SECRET": SESSION_SECRET,
            "UH_EDITORS": EDITOR,
            "UH_PRIVACY_NAME": "E2E Operator",
            "UH_PRIVACY_CONTACT": "mail@example.org",
            "UH_PORT": str(hosted_port),
        }
        servers = [
            start(repo, logs[0], ["serve", "--port", str(port)], {}),
            start(repo, logs[1], ["serve-hosted"], hosted_env),
        ]
        try:
            for address, server in zip((url, hosted_url), servers, strict=True):
                wait_until_up(address, server)
            env = {
                **os.environ,
                "E2E_URL": url,
                "E2E_HOSTED_URL": hosted_url,
                "E2E_EDITOR_COOKIE": cookie_of(EDITOR, 1),
                "E2E_GUEST_COOKIE": cookie_of("e2e-guest", 2),
                "E2E_REPO": str(repo),
            }
            code = subprocess.run(
                ["npx", "playwright", "test", *args],
                cwd=web,
                env=env,
                stdout=stdout,
                stderr=None if stdout is None else subprocess.STDOUT,
                check=False,
            ).returncode
        finally:
            for server in servers:
                stop(server)
        if code != 0:
            for log in logs:
                text = log.read_text(errors="replace")[-3000:]
                if stdout is None:
                    print(text)
                else:
                    stdout.write(text.encode())
        return code


def run_shard(number: int) -> tuple[int, str]:
    # Playwright empties its output folder at the start, so each shard needs its own.
    args = [
        "--project=main",
        f"--shard={number}/{SHARDS}",
        f"--output=test-results/shard-{number}",
    ]
    with tempfile.TemporaryFile() as out:
        code = run_suite(args, out)
        out.seek(0)
        return code, out.read().decode(errors="replace")


def run_all() -> int:
    codes = []
    with ThreadPoolExecutor(SHARDS) as pool:
        for code, output in pool.map(run_shard, range(1, SHARDS + 1)):
            print(output, flush=True)
            codes.append(code)
    codes.append(run_suite(["--project=speed", "--output=test-results/speed"]))
    return max(codes, key=abs)


def main() -> int:
    # Must be current here: the servers would run `npm ci` through the symlink.
    ensure_ui_built(ROOT / "web")
    args = sys.argv[1:]
    return run_suite(args) if args else run_all()


if __name__ == "__main__":
    sys.exit(main())
