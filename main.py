#!/usr/bin/env python3
import shlex
import subprocess
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from uh.app import create_store, new_anki_guid, openapi_json, serve_hosted
from uh.app import serve as serve_app
from uh.cli import (
    anki_edits_command,
    release_files_command,
    sync_command,
    translations_command,
    validate_command,
)

COMMANDS = {
    "commit-messages": "uv run python -m tools.commit_messages",
    "format": "uv run ruff format",
    "format-check": "uv run ruff format --check",
    "lint": "uv run ruff check",
    "typecheck": "uv run mypy",
    "test": "uv run pytest -n auto",
    "validate": "uv run main.py validate",
    "web": "uv run python -m tools.check_web web",
    "site": "uv run main.py sync && uv run python -m tools.check_web site",
    "test-e2e": "uv run python -m tools.e2e",
    "check-release": "uv run main.py validate && uv run pytest --no-cov -n 0"
    " tests/test_repo_hygiene.py tests/test_anki_edits.py"
    " -k 'markdown_links or test_anki_edits'",
    "check-apkg": "uv run python -m tools.check_apkg",
    "test-image": "uv run python -m tools.check_image",
    "app-notes": "uv run python -m tools.app_notes",
}
# The checks of a group run at the same time. test-e2e measures speed, so it runs alone.
CHECK_GROUPS = [
    ["commit-messages", "format-check", "lint", "typecheck", "validate"],
    ["test", "web", "site"],
    ["test-e2e"],
]


def run(cmd: str) -> None:
    """Run a shell command and exit if it fails."""
    result = subprocess.run(cmd, shell=True)
    if result.returncode != 0:
        sys.exit(result.returncode)


def anki_edits() -> None:
    """List or apply the edits of a CrowdAnki export."""
    store = create_store(Path(__file__).resolve().parent)
    sys.exit(anki_edits_command(sys.argv[2:], store))


def validate() -> None:
    """Validate the data files; `--auto-fix` applies unambiguous fixes."""
    repo = Path(__file__).resolve().parent
    sys.exit(validate_command(sys.argv[2:], repo, new_anki_guid))


def translations() -> None:
    """Report missing and old translations; never fails."""
    repo = Path(__file__).resolve().parent
    sys.exit(translations_command(sys.argv[2:], repo, create_store))


def serve() -> None:
    """Start the local web app and API on 127.0.0.1."""
    serve_app(sys.argv[2:])


def hosted() -> None:
    """Start the public server; settings come from the environment."""
    serve_hosted()


def gen_api() -> None:
    """Write web/openapi.json and the generated TypeScript API types."""
    web = Path(__file__).resolve().parent / "web"
    (web / "openapi.json").write_text(openapi_json(), encoding="utf-8")
    run("npm run --prefix web gen-api")


def check() -> None:
    """Run all checks; stop after the first group with a failure."""
    for group in CHECK_GROUPS:
        with ThreadPoolExecutor(len(group)) as pool:
            codes = dict(zip(group, pool.map(_run_target, group), strict=True))
        if failed := [target for target, code in codes.items() if code != 0]:
            print(f"check failed: {', '.join(failed)}")
            sys.exit(codes[failed[0]])


def _run_target(target: str) -> int:
    start = time.monotonic()
    result = subprocess.run(
        COMMANDS[target],
        shell=True,
        check=False,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
    )
    failed = result.returncode != 0
    summary = f"{target}: {'FAILED' if failed else 'OK'}"
    seconds = time.monotonic() - start
    print(f"{summary} ({seconds:.0f} s)\n{result.stdout if failed else ''}", end="")
    sys.stdout.flush()
    return result.returncode


def fix() -> None:
    """Format and fix lint errors."""
    run("uv run ruff format")
    run("uv run ruff check --fix")


def bump_version() -> None:
    """Bump version in description.html."""
    args = " ".join(sys.argv[2:])
    run(f"uv run python tools/bump_version.py {args}")


def sync() -> None:
    """Write the Anki deck to build/ and validate the data."""
    sys.exit(sync_command(create_store(Path(__file__).resolve().parent)))


def release_files() -> None:
    """Write the CrowdAnki files of a release to build/, one ZIP per language."""
    store = create_store(Path(__file__).resolve().parent)
    sys.exit(release_files_command(store))


def main() -> None:
    if len(sys.argv) < 2:
        print("Usage: python main.py <command>")
        print("\nAvailable commands:")
        print("  sync                Write the Anki deck to build/ and validate")
        print("  source-to-anki      The same as sync")
        print("  release-files       sync, and one CrowdAnki ZIP per language")
        print("  anki-edits          List the edits made in Anki, from build/")
        print("                      Use [<deck.json>] [--base <deck.json>]")
        print("                      Use --apply all|1,3 to write them")
        print("  validate            Validate the data files")
        print("                      Use --auto-fix to automatically apply fixes")
        print("  translations        Report missing and old translations")
        print("                      Use --list to name the missing ones too")
        print("  commit-messages     Check commit messages")
        print("                      Use [<git range>], default: not on origin/main")
        print("  format, format-check, lint, typecheck, test, web, site, test-e2e")
        print("                      Single checks")
        print("  serve               Start the local web app and API (127.0.0.1)")
        print("                      Use --port <n> (or UH_PORT), --no-ui")
        print(
            "  serve-hosted        Public server, set up by UH_* variables\n"
            "  gen-api             Write web/openapi.json and web/src/lib/api-types.ts"
        )
        print("  check               Run all checks, stop after a group that fails")
        print("  check-release       Short check for a commit of only a deck version")
        print("  fix                 Format and fix lint errors")
        print("  check-apkg          Test a release file: <new .apkg> <old .apkg>...")
        print("                      Use --language de [--beside <other .apkg>]")
        print("  test-image          Build the Docker image and test it")
        print("  app-notes           Print the release text of app/v<version>")
        print("  bump-version        Bump version in description.html")
        print("                      Use [major|minor|patch] [--dev]")
        sys.exit(1)

    command = sys.argv[1]
    commands = {
        "sync": sync,
        "source-to-anki": sync,
        "release-files": release_files,
        "anki-edits": anki_edits,
        "validate": validate,
        "translations": translations,
        "serve": serve,
        "serve-hosted": hosted,
        "gen-api": gen_api,
        "check": check,
        "fix": fix,
        "bump-version": bump_version,
    }

    if command in COMMANDS and command != "validate":
        run(f"{COMMANDS[command]} {shlex.join(sys.argv[2:])}")
        return

    if command not in commands:
        print(f"Unknown command: {command}")
        print(f"Available commands: {', '.join(commands.keys())}")
        sys.exit(1)

    commands[command]()


if __name__ == "__main__":
    main()
