"""Print the text of the GitHub release for a tag of the app, from its changelog."""

import re
import sys
from pathlib import Path

CHANGELOG = Path(__file__).resolve().parent.parent / "CHANGELOG-APP.md"
REPOSITORY = "https://github.com/omarkohl/ultimate-history"
IMAGE = "ghcr.io/omarkohl/ultimate-history"
HEADING = re.compile(r"^## (\S+).*$", re.MULTILINE)


def versions(text: str) -> dict[str, str]:
    """The text of each version, the newest one first."""
    _, *parts = HEADING.split(text)
    return dict(zip(parts[::2], map(str.strip, parts[1::2]), strict=True))


def notes_of(text: str, version: str) -> str:
    found = versions(text)
    changes = found.get(version, "")
    if version == "Unreleased" or not re.search(r"^[^#\s]", changes, re.MULTILINE):
        sys.exit(f"{CHANGELOG.name} has no text for {version}")
    tag = f"app/v{version}"
    hosting = f"{REPOSITORY}/blob/{tag}/docs/hosting.md"
    lines = [changes, "", f"**Docker image:** `{IMAGE}:{version}` ([setup]({hosting}))"]
    names = list(found)
    if older := names[names.index(version) + 1 :]:
        compare = f"{REPOSITORY}/compare/app/v{older[0]}...{tag}"
        lines += ["", f"**All changes:** {compare}"]
    return "\n".join(lines)


def main(argv: list[str], changelog: Path = CHANGELOG) -> None:
    tag = argv[0] if argv else ""
    if not tag.startswith("app/v"):
        sys.exit("usage: main.py app-notes app/v<version>")
    print(notes_of(changelog.read_text(encoding="utf-8"), tag.removeprefix("app/v")))


if __name__ == "__main__":
    main(sys.argv[1:])
