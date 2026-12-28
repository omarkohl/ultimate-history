from pathlib import Path

import pytest

import main


def use_commands(monkeypatch: pytest.MonkeyPatch, commands: dict[str, str]) -> None:
    monkeypatch.setattr(main, "COMMANDS", commands)
    monkeypatch.setattr(main, "CHECK_GROUPS", [[name] for name in commands])


def test_check_runs_all_targets_in_order(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    log = tmp_path / "log"
    use_commands(monkeypatch, {"a": f"echo a >> {log}", "b": f"echo b >> {log}"})

    main.check()

    assert log.read_text() == "a\nb\n"


def test_check_stops_at_first_failure_and_names_it(
    monkeypatch: pytest.MonkeyPatch,
    tmp_path: Path,
    capsys: pytest.CaptureFixture[str],
) -> None:
    log = tmp_path / "log"
    use_commands(
        monkeypatch,
        {"a": f"echo a >> {log}", "b": "exit 3", "c": f"echo c >> {log}"},
    )

    with pytest.raises(SystemExit) as exit_info:
        main.check()

    assert exit_info.value.code == 3
    assert log.read_text() == "a\n"
    assert "check failed: b" in capsys.readouterr().out


def test_checks_of_a_group_run_at_the_same_time(
    monkeypatch: pytest.MonkeyPatch, tmp_path: Path
) -> None:
    def meet(own: str, other: str) -> str:
        wait = f"for i in $(seq 100); do [ -e {tmp_path}/{other} ] && exit 0"
        return f"touch {tmp_path}/{own}; {wait}; sleep 0.1; done; exit 1"

    monkeypatch.setattr(main, "COMMANDS", {"a": meet("a", "b"), "b": meet("b", "a")})
    monkeypatch.setattr(main, "CHECK_GROUPS", [["a", "b"]])

    main.check()


def test_only_a_failed_check_shows_its_output(
    monkeypatch: pytest.MonkeyPatch, capsys: pytest.CaptureFixture[str]
) -> None:
    commands = {"bad": "echo why; exit 3", "good": "echo fine", "later": "echo later"}
    monkeypatch.setattr(main, "COMMANDS", commands)
    monkeypatch.setattr(main, "CHECK_GROUPS", [["bad", "good"], ["later"]])

    with pytest.raises(SystemExit):
        main.check()

    out = capsys.readouterr().out
    assert "why" in out
    assert "good: OK" in out
    assert "fine" not in out
    assert "check failed: bad" in out
    assert "later" not in out
