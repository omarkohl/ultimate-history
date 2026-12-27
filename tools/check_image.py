"""Build the Docker image and test it with the limits of deploy/compose.yaml."""

import json
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.request
from pathlib import Path

from tools.e2e import free_port, make_remote

ROOT = Path(__file__).resolve().parent.parent
IMAGE = "ultimate-history:test"
VERSION = "1.2.3"
START_SECONDS = 60


def docker(*args: str) -> str:
    done = subprocess.run(["docker", *args], capture_output=True, text=True)
    if done.returncode != 0:
        sys.exit(f"docker {args[0]} failed: {done.stderr.strip()}")
    return done.stdout.strip()


def start(folder: Path, port: int) -> str:
    # The user of the container does not own the mounted repository.
    (folder / "gitconfig").write_text("[safe]\n\tdirectory = *\n")
    return docker(
        "run",
        "--detach",
        "--read-only",
        "--tmpfs=/tmp",
        "--cap-drop=ALL",
        "--security-opt=no-new-privileges:true",
        f"--publish=127.0.0.1:{port}:8765",
        f"--volume={folder / 'repo'}:/remote:ro",
        f"--volume={folder / 'gitconfig'}:/etc/gitconfig:ro",
        f"--env=UH_PUBLIC_URL=http://127.0.0.1:{port}",
        "--env=UH_GIT_REMOTE=/remote",
        IMAGE,
    )


def wait_until_healthy(container: str) -> None:
    state = ""
    end = time.monotonic() + START_SECONDS
    while time.monotonic() < end:
        state = docker(
            "inspect", "--format={{.State.Status}} {{.State.Health.Status}}", container
        )
        if state == "running healthy":
            return
        if not state.startswith("running"):
            break
        time.sleep(0.5)
    sys.exit(f"the container is not healthy: {state}")


def check(container: str, url: str) -> None:
    wait_until_healthy(container)
    with urllib.request.urlopen(url, timeout=5) as response:
        if b'<div id="root">' not in response.read():
            sys.exit("the image does not serve the web app")
    with urllib.request.urlopen(f"{url}api/session", timeout=5) as response:
        if json.load(response)["version"] != VERSION:
            sys.exit("the image does not know its version")
    docker("exec", container, "cat", "/app/LICENSE-CODE")


def main() -> int:
    build = ["docker", "build", f"--tag={IMAGE}", f"--build-arg=UH_VERSION={VERSION}"]
    subprocess.run([*build, "."], cwd=ROOT, check=True)
    with tempfile.TemporaryDirectory(prefix="uh-image-") as tmp:
        folder = Path(tmp)
        folder.chmod(0o755)
        shutil.copytree(ROOT / "src", folder / "repo" / "src")
        make_remote(folder / "repo")
        port = free_port()
        container = start(folder, port)
        try:
            check(container, f"http://127.0.0.1:{port}/")
        except BaseException:
            subprocess.run(["docker", "logs", "--tail=50", container])
            raise
        finally:
            docker("rm", "--force", "--volumes", container)
    print("The image works.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
