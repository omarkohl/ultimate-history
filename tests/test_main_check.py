from pathlib import Path

import pytest

import main


def use_commands(monkeypatch: pytest.MonkeyPatch, commands: dict[str, str]) -> None:
    monkeypatch.setattr(main, "COMMANDS", commands)
    monkeypatch.setattr(main, "CHECK_ORDER", list(commands))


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
