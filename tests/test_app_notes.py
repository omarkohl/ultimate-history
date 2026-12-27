from pathlib import Path

import pytest

from tools.app_notes import CHANGELOG, main, notes_of, versions

TEXT = """# Changelog

## Unreleased

### New
- Not yet

## 0.4.0 - 2026-12-28

### New
- Spanish

### Update from 0.3.1
- Nothing

## 0.3.1 - 2026-12-25

- Old
"""


def test_the_notes_are_the_section_of_the_version() -> None:
    notes = notes_of(TEXT, "0.4.0")
    assert notes.startswith("### New\n- Spanish\n\n### Update from 0.3.1\n- Nothing\n")
    assert "Not yet" not in notes
    assert "Old" not in notes
    assert "ghcr.io/omarkohl/ultimate-history:0.4.0" in notes
    assert "/compare/app/v0.3.1...app/v0.4.0" in notes


def test_the_oldest_version_has_nothing_to_compare_with() -> None:
    assert "/compare/" not in notes_of(TEXT, "0.3.1")


@pytest.mark.parametrize("version", ["0.5.0", "0.4", "Unreleased"])
def test_a_version_without_a_section_stops_the_release(version: str) -> None:
    with pytest.raises(SystemExit, match="has no text"):
        notes_of(TEXT + "\n## 0.4\n\n### New\n", version)


def test_the_command_takes_the_tag(
    tmp_path: Path, capsys: pytest.CaptureFixture[str]
) -> None:
    file = tmp_path / "changelog.md"
    file.write_text(TEXT)
    main(["app/v0.4.0"], file)
    assert "- Spanish" in capsys.readouterr().out
    with pytest.raises(SystemExit, match="app/v"):
        main(["v0.4.0"], file)


def test_the_changelog_can_be_read_and_its_links_work_in_a_release() -> None:
    text = CHANGELOG.read_text()
    assert "0.3.1" in versions(text)
    assert "](http" in text
    assert text.count("](") == text.count("](http")
