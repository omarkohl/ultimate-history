import io
import json
import os
import re
import subprocess
import sys
import tokenize
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
LINK = re.compile(r"\[[^\]]*\]\(([^)\s]+)(?:\s+\"[^\"]*\")?\)")
SUPPRESSION = re.compile(r"#\s*(noqa\b|type:\s*ignore\b)")
SUPPRESSION_WITH_REASON = re.compile(
    r"#\s*(noqa(:\s*[A-Z0-9, ]+?)?|type:\s*ignore(\[[a-z0-9\-, ]+\])?)\s+#\s*\S"
)
FILE_SUPPRESSION = re.compile(r"#\s*((ruff|flake8):\s*noqa\b|mypy:)")


def repo_files(*patterns: str) -> list[Path]:
    out = subprocess.run(
        ["git", "ls-files", "--cached", "--others", "--exclude-standard", *patterns],
        cwd=ROOT,
        check=True,
        capture_output=True,
        text=True,
    ).stdout
    return [ROOT / line for line in out.splitlines() if (ROOT / line).exists()]


def broken_links(md_file: Path) -> list[str]:
    broken = []
    in_fence = False
    for line in md_file.read_text(encoding="utf-8").splitlines():
        if line.lstrip().startswith("```"):
            in_fence = not in_fence
        if in_fence:
            continue
        for target in LINK.findall(line):
            if re.match(r"[a-z][a-z0-9+.-]*:", target) or target.startswith("#"):
                continue
            path = target.split("#", 1)[0]
            if not (md_file.parent / path).exists():
                broken.append(target)
    return broken


def bad_suppressions(source: str) -> list[int]:
    lines = []
    for token in tokenize.generate_tokens(io.StringIO(source).readline):
        if token.type != tokenize.COMMENT:
            continue
        if FILE_SUPPRESSION.search(token.string) or (
            SUPPRESSION.search(token.string)
            and not SUPPRESSION_WITH_REASON.search(token.string)
        ):
            lines.append(token.start[0])
    return lines


def test_markdown_links_point_to_existing_files() -> None:
    broken = [
        f"{f.relative_to(ROOT)}: {target}"
        for f in repo_files("*.md")
        for target in broken_links(f)
    ]
    assert broken == []


def test_broken_link_is_detected(tmp_path: Path) -> None:
    doc = tmp_path / "doc.md"
    doc.write_text("[ok](doc.md#a) [web](https://x.org) [bad](missing.md#b)\n")
    assert broken_links(doc) == ["missing.md#b"]


def test_links_in_code_fences_are_ignored(tmp_path: Path) -> None:
    doc = tmp_path / "doc.md"
    doc.write_text("```\n[bad](missing.md)\n```\n")
    assert broken_links(doc) == []


def test_suppressions_are_per_line_with_a_reason() -> None:
    missing = [
        f"{f.relative_to(ROOT)}:{n}"
        for f in repo_files("*.py")
        for n in bad_suppressions(f.read_text(encoding="utf-8"))
    ]
    assert missing == []


@pytest.mark.parametrize(
    "comment",
    [
        "# noqa",
        "# noqa: F401",
        "# type: ignore",
        "# type: ignore[assignment]",
        "# noqa: F401 -- reason",
        "# noqa: F401  #",
    ],
)
def test_suppression_without_reason_is_detected(comment: str) -> None:
    assert bad_suppressions(f"x = 1  {comment}\n") == [1]


@pytest.mark.parametrize(
    "comment",
    [
        "# noqa: F401  # reason",
        "# noqa: E501, F401  # reason",
        "# noqa  # reason",
        "# type: ignore[assignment]  # reason",
        "# type: ignore  # reason",
    ],
)
def test_suppression_with_reason_is_accepted(comment: str) -> None:
    assert bad_suppressions(f"x = 1  {comment}\n") == []


@pytest.mark.parametrize(
    "comment",
    [
        "# ruff: noqa  # reason",
        "# ruff: noqa: E501  # reason",
        "# flake8: noqa  # reason",
        "# mypy: ignore-errors  # reason",
    ],
)
def test_file_level_suppression_is_detected(comment: str) -> None:
    assert bad_suppressions(f"{comment}\nx = 1\n") == [1]


def test_strings_mentioning_noqa_are_not_suppressions() -> None:
    assert bad_suppressions('x = "# noqa"\n') == []


def test_reason_format_is_understood_by_ruff_and_mypy(tmp_path: Path) -> None:
    sample = tmp_path / "sample.py"
    sample.write_text(
        "import os  # noqa: F401  # reason\n"
        'x: int = "a"  # type: ignore[assignment]  # reason\n'
    )
    ruff = subprocess.run(
        [
            sys.executable,
            "-m",
            "ruff",
            "check",
            "--isolated",
            "--select",
            "F,RUF100",
            str(sample),
        ],
        capture_output=True,
        text=True,
        check=False,
    )
    mypy = subprocess.run(
        [sys.executable, "-m", "mypy", "--strict", "--no-incremental", str(sample)],
        cwd=tmp_path,
        capture_output=True,
        text=True,
        check=False,
    )
    assert (ruff.returncode, mypy.returncode) == (0, 0), ruff.stdout + mypy.stdout


def run_commit_hook(tmp_path: Path, command: str) -> int:
    (tmp_path / "main.py").write_text("import sys\nsys.exit(1)\n")
    return subprocess.run(
        [ROOT / ".claude" / "hooks" / "check-before-commit.sh"],
        input=json.dumps({"tool_input": {"command": command}}),
        env={**os.environ, "CLAUDE_PROJECT_DIR": str(tmp_path)},
        capture_output=True,
        text=True,
        check=False,
    ).returncode


@pytest.mark.parametrize(
    "command",
    [
        "jj commit -m x",
        "jj squash",
        "  jj squash --into wr",
        "cd /repo && jj commit -m x",
        "jj --no-pager -R . commit",
        "git commit -m x",
        "cd /repo && git -C . commit --amend",
    ],
)
def test_commit_hook_blocks_commit_when_check_fails(
    tmp_path: Path, command: str
) -> None:
    assert run_commit_hook(tmp_path, command) == 2


@pytest.mark.parametrize("command", ["jj log", "jj new", "git status", "git log"])
def test_commit_hook_ignores_other_commands(tmp_path: Path, command: str) -> None:
    assert run_commit_hook(tmp_path, command) == 0


def run_commit_hook_with_changes(
    tmp_path: Path, command: str, changed_files: list[str] | None
) -> subprocess.CompletedProcess[str]:
    bin_dir = tmp_path / "bin"
    bin_dir.mkdir()
    fake_jj = bin_dir / "jj"
    changed = tmp_path / "changed.txt"
    if changed_files is not None:
        changed.write_text("".join(f"{name}\n" for name in changed_files))
    fake_jj.write_text(f"#!/bin/sh\ncat {changed}\n")
    fake_jj.chmod(0o755)
    (tmp_path / "main.py").write_text(
        "import pathlib, sys\n"
        f"pathlib.Path({str(tmp_path / 'ran')!r}).write_text(' '.join(sys.argv[1:]))\n"
    )
    return subprocess.run(
        [ROOT / ".claude" / "hooks" / "check-before-commit.sh"],
        input=json.dumps({"tool_input": {"command": command}}),
        env={
            **os.environ,
            "CLAUDE_PROJECT_DIR": str(tmp_path),
            "PATH": f"{bin_dir}:{os.environ['PATH']}",
        },
        capture_output=True,
        text=True,
        check=False,
    )


def target_run_by_commit_hook(
    tmp_path: Path, command: str, changed_files: list[str] | None
) -> str:
    run_commit_hook_with_changes(tmp_path, command, changed_files)
    return (tmp_path / "ran").read_text()


def test_commit_hook_stops_commit_without_changes_before_any_check(
    tmp_path: Path,
) -> None:
    result = run_commit_hook_with_changes(tmp_path, "./edit.sh && jj commit -m x", [])

    assert result.returncode == 2
    assert "separate command" in result.stderr
    assert not (tmp_path / "ran").exists()


def test_commit_hook_runs_only_validate_for_data_only_commit(tmp_path: Path) -> None:
    ran = target_run_by_commit_hook(
        tmp_path, "jj commit -m x", ["src/data/notes/cDE.json", "src/media/uh_a.jpg"]
    )

    assert ran == "validate"


@pytest.mark.parametrize("command", ["jj commit -m x", "jj squash"])
def test_commit_hook_runs_only_the_link_test_for_docs_only_commit(
    tmp_path: Path, command: str
) -> None:
    ran = target_run_by_commit_hook(
        tmp_path,
        command,
        ["docs/development.md", "docs/imgs/a.png", "README.md", ".claude/CLAUDE.md"],
    )

    assert ran == "test --no-cov -n 0 tests/test_repo_hygiene.py -k markdown_links"


def test_commit_hook_runs_the_short_check_for_a_release_commit(tmp_path: Path) -> None:
    ran = target_run_by_commit_hook(
        tmp_path,
        "jj commit -m x",
        ["CHANGELOG.md", "docs/a.md", "src/headers/description.html"],
    )

    assert ran == "check-release"


@pytest.mark.parametrize(
    "changed_files",
    [
        ["src/headers/description.html", "src/uh/cli.py"],
        ["src/headers/description.html", "src/data/notes/cDE.json"],
        ["src/data/notes/cDE.json", "src/uh/cli.py"],
        ["src/data2/notes/cDE.json"],
        ["docs/development.md", "src/uh/cli.py"],
        ["docs/development.md", "src/data/notes/cDE.json"],
        ["src/docs/a.html"],
        None,
    ],
)
def test_commit_hook_runs_full_check_unless_commit_is_data_or_docs_only(
    tmp_path: Path, changed_files: list[str] | None
) -> None:
    ran = target_run_by_commit_hook(tmp_path, "jj commit -m x", changed_files)

    assert ran == "check"


@pytest.mark.parametrize("command", ["jj squash", "jj squash --into wr"])
def test_commit_hook_runs_only_validate_for_data_only_squash(
    tmp_path: Path, command: str
) -> None:
    ran = target_run_by_commit_hook(tmp_path, command, ["src/data/notes/cDE.json"])

    assert ran == "validate"


@pytest.mark.parametrize(
    "command",
    [
        "jj squash -r wr",
        "jj squash -rwr",
        "jj squash --revision=wr",
        "jj squash --from wr --into yz",
        "jj squash -f wr",
        "jj commit -m x && jj squash --from wr",
    ],
)
def test_commit_hook_runs_full_check_for_squash_of_another_revision(
    tmp_path: Path, command: str
) -> None:
    ran = target_run_by_commit_hook(tmp_path, command, ["docs/development.md"])

    assert ran == "check"
