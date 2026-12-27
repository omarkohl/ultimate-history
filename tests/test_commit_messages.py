import re
import subprocess
import sys
from pathlib import Path

import pytest

import main

ROOT = Path(__file__).resolve().parent.parent
BOT = "dependabot[bot] <49699333+dependabot[bot]@users.noreply.github.com>"


def git(repo: Path, *args: str) -> None:
    user = ["-c", "user.name=T", "-c", "user.email=t@example.org"]
    subprocess.run(
        ["git", *user, "-c", "commit.gpgsign=false", *args],
        cwd=repo,
        check=True,
        capture_output=True,
    )


def commit(repo: Path, message: str, *args: str) -> None:
    git(repo, "commit", "-q", "--allow-empty", "--cleanup=verbatim", "-m", message)
    if args:
        git(repo, "commit", "-q", "--allow-empty", "--amend", "--no-edit", *args)


@pytest.fixture
def repo(tmp_path: Path) -> Path:
    git(tmp_path, "init", "-q", "-b", "main")
    commit(tmp_path, "An old message that follows no rule")
    git(tmp_path, "update-ref", "refs/remotes/origin/main", "HEAD")
    return tmp_path


def check(repo: Path, *args: str) -> tuple[int, str]:
    done = subprocess.run(
        [sys.executable, ROOT / "tools" / "commit_messages.py", *args],
        cwd=repo,
        capture_output=True,
        text=True,
        check=False,
    )
    return done.returncode, done.stdout + done.stderr


@pytest.mark.parametrize(
    "message",
    [
        "feat: x",
        "fix(web): x",
        "refactor(api)!: x",
        "data: edit Otto von Bismarck",
        "fix: " + "é" * 67,
        "fix: x\n\n" + "b" * 39 + " " + "b" * 40,
        "fix: x\n\nhttps://example.org/" + "u" * 80,
    ],
)
def test_a_good_message_is_accepted(repo: Path, message: str) -> None:
    commit(repo, message)
    code, output = check(repo)
    assert code == 0, output


@pytest.mark.parametrize(
    ("message", "problem"),
    [
        ("add a thing", "type"),
        ("feature: x", "type"),
        ("Fix: x", "type"),
        ("fix:x", "type"),
        ("fix: " + "s" * 68, "73"),
        ("fix: x\nno empty line", "empty line"),
        ("fix: x\n\n" + "b" * 40 + " " + "b" * 40, "81"),
    ],
)
def test_a_bad_message_is_named_with_its_problem(
    repo: Path, message: str, problem: str
) -> None:
    commit(repo, message)
    code, output = check(repo)
    assert code == 1
    assert message.splitlines()[0] in output
    assert problem in output


def test_every_new_commit_is_checked(repo: Path) -> None:
    commit(repo, "first bad")
    commit(repo, "fix: good")
    commit(repo, "second bad")
    _, output = check(repo)
    assert "first bad" in output
    assert "second bad" in output
    assert "good" not in output


def test_a_range_can_be_given(repo: Path) -> None:
    commit(repo, "bad")
    commit(repo, "fix: good")
    assert check(repo, "HEAD~1..HEAD")[0] == 0
    assert check(repo, "HEAD~2..HEAD")[0] == 1


def test_merges_and_dependabot_commits_are_skipped(repo: Path) -> None:
    git(repo, "checkout", "-q", "-b", "side")
    commit(repo, "fix: side")
    git(repo, "checkout", "-q", "main")
    commit(repo, "Bump a lot of things", f"--author={BOT}")
    git(repo, "merge", "-q", "--no-ff", "-m", "Merge side", "side")
    code, output = check(repo)
    assert code == 0, output


def test_an_unknown_range_is_an_error(repo: Path) -> None:
    assert check(repo, "missing..HEAD")[0] != 0


def test_make_lists_every_target() -> None:
    makefile = (ROOT / "Makefile").read_text()
    targets = set(re.findall(r"^([a-z0-9-]+):", makefile, re.MULTILINE))
    listed = subprocess.run(
        ["make"], cwd=ROOT, check=True, capture_output=True, text=True
    ).stdout
    assert targets == set(re.findall(r"^  ([a-z0-9-]+) ", listed, re.MULTILINE))
    assert targets >= {*main.COMMANDS, "check", "commit-messages"}
