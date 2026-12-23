"""Run the Playwright tests against a server on a temp copy of the repo."""

import os
import shutil
import socket
import subprocess
import sys
import tempfile
import time
import urllib.request
from pathlib import Path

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


def make_remote(repo: Path) -> None:
    """The hosted server clones the data, so it needs a commit to clone."""
    user = ["-c", "user.name=e2e", "-c", "user.email=e2e@localhost"]
    for args in (
        ["init", "--quiet", "--initial-branch=main"],
        ["add", "src/data", "src/media"],
        [*user, "commit", "--quiet", "--no-gpg-sign", "--message=start"],
    ):
        subprocess.run(["git", *args], cwd=repo, check=True)


def main() -> int:
    web = ROOT / "web"
    # Must be current here: the server would run `npm ci` through the symlink below.
    ensure_ui_built(web)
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
                "E2E_REPO": str(repo),
            }
            args = ["npx", "playwright", "test", *sys.argv[1:]]
            code = subprocess.run(args, cwd=web, env=env, check=False).returncode
        finally:
            for server in servers:
                stop(server)
        if code != 0:
            for log in logs:
                print(log.read_text(errors="replace")[-3000:])
        return code


if __name__ == "__main__":
    sys.exit(main())
