import json
import os
import subprocess
import sys
from pathlib import Path
from typing import Any

import pytest

HOOKS = Path(__file__).parent.parent / ".claude" / "hooks"


def run_hook(name: str, project: Path, payload: dict[str, object]) -> Any:
    env = {**os.environ, "CLAUDE_PROJECT_DIR": str(project)}
    result = subprocess.run(
        [sys.executable, str(HOOKS / name)],
        input=json.dumps(payload),
        capture_output=True,
        text=True,
        env=env,
        check=True,
    )
    return json.loads(result.stdout) if result.stdout.strip() else None


def start_run(project: Path, plan: str, progress: str = "## Blocked\n") -> None:
    run = project / ".claude" / "run"
    run.mkdir(parents=True)
    (run / "ACTIVE").touch()
    (run / "PLAN.md").write_text(plan)
    (run / "PROGRESS.md").write_text(progress)


def bash(command: str) -> dict[str, object]:
    return {"tool_input": {"command": command}}


@pytest.mark.parametrize(
    "command",
    [
        "jj git push",
        "git push origin main",
        "cd x && jj git push -b y",
        "gh pr create --fill",
        "gh pr merge 3",
    ],
)
def test_push_and_pr_are_denied_during_a_run(tmp_path: Path, command: str) -> None:
    start_run(tmp_path, "- [ ] 1.1 a\n")
    out = run_hook("guard-bash.py", tmp_path, bash(command))
    assert out is not None
    assert out["hookSpecificOutput"]["permissionDecision"] == "deny"


@pytest.mark.parametrize(
    "command", ["jj commit -m x", "jj log", "gh pr view 3", "echo git pushed"]
)
def test_other_commands_are_allowed_during_a_run(tmp_path: Path, command: str) -> None:
    start_run(tmp_path, "- [ ] 1.1 a\n")
    assert run_hook("guard-bash.py", tmp_path, bash(command)) is None


def test_push_is_allowed_without_a_run(tmp_path: Path) -> None:
    assert run_hook("guard-bash.py", tmp_path, bash("jj git push")) is None


def test_stop_is_blocked_while_steps_are_open(tmp_path: Path) -> None:
    start_run(tmp_path, "- [x] 1.1 a\n- [ ] 1.2 b\n")
    out = run_hook("stop-continue.py", tmp_path, {})
    assert out is not None
    assert out["decision"] == "block"


@pytest.mark.parametrize(
    ("plan", "progress", "payload"),
    [
        ("- [x] 1.1 a\n", "## Blocked\n", {}),
        ("- [ ] 1.1 a\n", "## Blocked\n\nNeed a decision on X.\n", {}),
        ("- [ ] 1.1 a\n", "## Blocked\n", {"stop_hook_active": True}),
    ],
    ids=["all done", "blocked", "second stop in a row"],
)
def test_stop_is_allowed(
    tmp_path: Path, plan: str, progress: str, payload: dict[str, object]
) -> None:
    start_run(tmp_path, plan, progress)
    assert run_hook("stop-continue.py", tmp_path, payload) is None


def test_stop_is_allowed_without_a_launched_run(tmp_path: Path) -> None:
    start_run(tmp_path, "- [ ] 1.1 a\n")
    (tmp_path / ".claude" / "run" / "ACTIVE").unlink()
    assert run_hook("stop-continue.py", tmp_path, {}) is None


def test_stop_is_allowed_when_the_plan_is_gone(tmp_path: Path) -> None:
    start_run(tmp_path, "- [ ] 1.1 a\n")
    (tmp_path / ".claude" / "run" / "PLAN.md").unlink()
    assert run_hook("stop-continue.py", tmp_path, {}) is None
