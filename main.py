#!/usr/bin/env python3
import subprocess
import sys
from pathlib import Path

from uh.app import create_store
from uh.app import serve as serve_app
from uh.cli import sync_command, validate_command

COMMANDS = {
    "format": "uv run ruff format",
    "format-check": "uv run ruff format --check",
    "lint": "uv run ruff check",
    "typecheck": "uv run mypy",
    "test": "uv run pytest",
    "validate": "uv run main.py validate",
}
CHECK_ORDER = ["format-check", "lint", "typecheck", "test", "validate"]


def run(cmd: str) -> None:
    """Run a shell command and exit if it fails."""
    result = subprocess.run(cmd, shell=True)
    if result.returncode != 0:
        sys.exit(result.returncode)


def source_to_anki() -> None:
    """Export source files to Anki."""
    run("uv run brainbrew run recipes/source_to_anki.yaml")


def anki_to_source() -> None:
    """Import Anki changes back to source."""
    run("uv run brainbrew run recipes/anki_to_source.yaml")


def validate() -> None:
    """Validate the data files; `--auto-fix` applies unambiguous fixes."""
    sys.exit(validate_command(sys.argv[2:], Path(__file__).resolve().parent))


def serve() -> None:
    """Start the local web app and API on 127.0.0.1."""
    serve_app(sys.argv[2:])


def check() -> None:
    """Run all checks; stop at the first failure."""
    for target in CHECK_ORDER:
        print(f"==> {target}", flush=True)
        result = subprocess.run(COMMANDS[target], shell=True, check=False)
        if result.returncode != 0:
            print(f"check failed: {target}")
            sys.exit(result.returncode)


def fix() -> None:
    """Format and fix lint errors."""
    run("uv run ruff format")
    run("uv run ruff check --fix")


def list_relationships() -> None:
    """List relationships between notes."""
    args = " ".join(sys.argv[2:])
    run(f"uv run python tools/list_relationships.py {args}")


def bump_version() -> None:
    """Bump version in description.html."""
    args = " ".join(sys.argv[2:])
    run(f"uv run python tools/bump_version.py {args}")


def sync() -> None:
    """Export to Anki, import back, canonicalize and validate."""
    sys.exit(sync_command(create_store(Path(__file__).resolve().parent)))


def main() -> None:
    if len(sys.argv) < 2:
        print("Usage: python main.py <command>")
        print("\nAvailable commands:")
        print("  sync                Export to Anki, import back, and validate")
        print("  source-to-anki      Export source files to Anki")
        print("  anki-to-source      Import Anki changes back to source")
        print("  validate            Validate references in CSV files")
        print("                      Use --auto-fix to automatically apply fixes")
        print("  format, format-check, lint, typecheck, test")
        print("                      Single checks")
        print("  serve               Start the local web app and API (127.0.0.1)")
        print("                      Use --port <n> (or UH_PORT), --no-ui")
        print("  check               Run all checks, stop at the first failure")
        print("  fix                 Format and fix lint errors")
        print("  list-relationships  List relationships between notes")
        print("                      Use --sort asc/desc, --search <term>, --limit <n>")
        print("  bump-version        Bump version in description.html")
        print("                      Use [major|minor|patch] [--dev]")
        sys.exit(1)

    command = sys.argv[1]
    commands = {
        "sync": sync,
        "source-to-anki": source_to_anki,
        "anki-to-source": anki_to_source,
        "validate": validate,
        "serve": serve,
        "check": check,
        "fix": fix,
        "list-relationships": list_relationships,
        "bump-version": bump_version,
    }

    if command in COMMANDS and command != "validate":
        run(COMMANDS[command])
        return

    if command not in commands:
        print(f"Unknown command: {command}")
        print(f"Available commands: {', '.join(commands.keys())}")
        sys.exit(1)

    commands[command]()


if __name__ == "__main__":
    main()
