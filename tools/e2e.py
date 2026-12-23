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


def main() -> int:
    web = ROOT / "web"
    # Must be current here: the server would run `npm ci` through the symlink below.
    ensure_ui_built(web)
    with tempfile.TemporaryDirectory(prefix="uh-e2e-") as tmp:
        repo = Path(tmp) / "repo"
        shutil.copytree(ROOT, repo, ignore=SKIP)
        (repo / "web" / "node_modules").symlink_to(web / "node_modules")
        port = free_port()
        url = f"http://127.0.0.1:{port}"
        log = Path(tmp) / "server.log"
        with log.open("wb") as out:
            server = subprocess.Popen(
                [sys.executable, "main.py", "serve", "--port", str(port)],
                cwd=repo,
                stdout=out,
                stderr=subprocess.STDOUT,
            )
            try:
                wait_until_up(url, server)
                env = {**os.environ, "E2E_URL": url, "E2E_REPO": str(repo)}
                args = ["npx", "playwright", "test", *sys.argv[1:]]
                code = subprocess.run(args, cwd=web, env=env, check=False).returncode
            finally:
                server.terminate()
                try:
                    server.wait(timeout=STOP_SECONDS)
                except subprocess.TimeoutExpired:
                    server.kill()
        if code != 0:
            print(log.read_text(errors="replace")[-3000:])
        return code


if __name__ == "__main__":
    sys.exit(main())
