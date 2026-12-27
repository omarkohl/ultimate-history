import argparse
import io
import json
import re
import subprocess
import urllib.request
import zipfile
from collections.abc import Callable
from pathlib import Path
from typing import Any

from uh.anki_edits import DeckNote, Edit, Names, Question, find_edits, read_deck
from uh.changeset import Changeset, Errors
from uh.codec import short_label
from uh.crowdanki import DECK_FOLDER, deck_folder, release_file, zip_decks
from uh.history import History
from uh.languages import read_wording
from uh.model import LANGUAGES, Language
from uh.store import FilesInvalidError, Store, read_data_files, write_data_file
from uh.sync import SyncError, sync
from uh.translations import Place, report, without_english
from uh.validation import Error, FixResult, autofix, check_files

RELEASES = "https://github.com/omarkohl/ultimate-history/releases/download"


def _print_errors(errors: list[Error]) -> None:
    for e in errors:
        where = f"{e.field} (note {e.guid!r})" if e.guid else e.field
        print(f"  [{e.code}] {where}: {e.message}")


def validate_command(
    argv: list[str], default_repo: Path, new_guid: Callable[[], str]
) -> int:
    parser = argparse.ArgumentParser(prog="main.py validate")
    parser.add_argument("--auto-fix", action="store_true")
    parser.add_argument("--repo", type=Path, default=default_repo)
    args = parser.parse_args(argv)
    data_dir = args.repo / "src" / "data"
    media_dir = args.repo / "src" / "media"

    def load() -> tuple[dict[str, bytes], list[str]]:
        files = read_data_files(data_dir)
        media = sorted(p.name for p in media_dir.iterdir() if p.is_file())
        return files, media

    files, media = load()
    if args.auto_fix:
        fixed = autofix(files, media, new_guid)
        if isinstance(fixed, FixResult):
            for name, content in fixed.files.items():
                if files.get(name) != content:
                    write_data_file(data_dir, name, content)
            for old, new in fixed.renames:
                (media_dir / old).rename(media_dir / new)
            files, media = load()
    errors = check_files(files, media)
    if errors:
        print(f"{len(errors)} validation error(s):")
        _print_errors(errors)
        if not args.auto_fix:
            print("Run with --auto-fix to apply the unambiguous fixes.")
        return 1
    print("No validation errors.")
    return 0


def translations_command(
    argv: list[str], default_repo: Path, open_store: Callable[[Path], Store]
) -> int:
    parser = argparse.ArgumentParser(prog="main.py translations")
    parser.add_argument("--list", action="store_true", help="name each text")
    parser.add_argument("--repo", type=Path, default=default_repo)
    args = parser.parse_args(argv)
    dataset, history = open_store(args.repo).dataset, History(args.repo)

    def title(guid: str) -> str:
        note = dataset.note(guid)
        return short_label(note) if note else ""

    def show(kind: str, place: Place) -> None:
        what = f"relation to {title(place.target)}" if place.target else place.field
        print(f"  {kind}: {title(place.guid)}, {what}")

    untold = without_english(dataset)
    print(f"en: {len(untold)} text(s) without English")
    for place in untold:
        show("no English", place)
    for language in LANGUAGES:
        found = report(dataset, language, history.committed(language))
        old, missing = len(found.old), len(found.missing)
        done = found.total - missing - old
        print(
            f"{language}: {done} of {found.total} texts translated, "
            f"{old} old, {missing} missing"
        )
        for place in found.old:
            show("old", place)
        if args.list:
            for place in found.missing:
                show("missing", place)
    return 0


def sync_command(store: Store) -> int:
    try:
        result = sync(store)
    except SyncError as e:
        print(e)
        return 1
    if result.errors:
        print(f"{len(result.errors)} validation error(s):")
        _print_errors(list(result.errors))
        return 1
    print("Synced. No validation errors.")
    if untold := without_english(store.dataset):
        print(
            f"Warning: {len(untold)} text(s) without English are in another language "
            "in the English deck: main.py translations"
        )
    return 0


def release_files_command(store: Store) -> int:
    if (code := sync_command(store)) == 0:
        for path in zip_decks(store.repo_dir):
            print(path.relative_to(store.repo_dir))
    return code


def _show(prefix: str, item: Edit | Question) -> None:
    print(f"{prefix} {item.title}, {item.field}")
    for sign, text in (("-", item.old), ("+", item.new)):
        for line in text.splitlines():
            print(f"     {sign} {line}")
    if isinstance(item, Question):
        print(f"     {item.why}")


def _names(repo: Path, deck: dict[str, Any]) -> Names | None:
    """The names of the language that the note types of the deck are in."""
    found = {m["name"] for m in deck["note_models"]}
    for language in LANGUAGES:
        wording = read_wording(repo, language)
        types = {t.name: kind for kind, t in wording.note_types.items()}
        if found & types.keys():
            fields = {name: english for english, name in wording.fields.items()}
            tags = {name: english for english, name in wording.tags.items()}
            return Names(language, types, fields, tags)
    return None


def _download(url: str) -> bytes:
    with urllib.request.urlopen(url, timeout=60) as answer:
        content: bytes = answer.read()
    return content


def _published(
    repo: Path,
    version: str,
    language: Language | None,
    download: Callable[[str], bytes],
) -> bytes:
    """The deck.json of a release: in git up to 0.5.0, then a file on GitHub."""
    folder = deck_folder(language)
    shown = subprocess.run(
        ["git", "show", f"v{version}:{(folder / 'deck.json').as_posix()}"],
        cwd=repo,
        capture_output=True,
        check=False,
    )
    if shown.returncode == 0:
        return shown.stdout
    name = release_file(language)
    kept = repo / ".cache" / "releases" / f"v{version}" / name
    if not kept.is_file():
        content = download(f"{RELEASES}/v{version}/{name}")
        kept.parent.mkdir(parents=True, exist_ok=True)
        kept.write_bytes(content)
    with zipfile.ZipFile(io.BytesIO(kept.read_bytes())) as file:
        return file.read(f"{folder.name}/deck.json")


def _release(
    repo: Path,
    export: dict[str, Any],
    base: Path | None,
    names: Names | None,
    download: Callable[[str], bytes],
) -> dict[str, DeckNote]:
    """The deck that the export comes from: its description has the version."""
    if base is not None:
        return read_deck(json.loads(base.read_text(encoding="utf-8")), names)
    version = re.search(r"Version:\s*</b>\s*([\w.-]+)", export.get("desc", ""))
    if version is None:
        raise ValueError("the export has no version of the deck")
    language = names.language if names else None
    try:
        deck = _published(repo, version[1], language, download)
    except (OSError, zipfile.BadZipFile) as e:
        raise ValueError(f"no release v{version[1]} ({e})") from e
    return read_deck(json.loads(deck), names)


def _chosen(text: str, count: int) -> list[int]:
    if text == "all":
        return list(range(count))
    numbers = [int(n) if n.strip().isdecimal() else 0 for n in text.split(",")]
    if not all(1 <= n <= count for n in numbers):
        raise SystemExit(f"--apply needs 'all' or numbers from 1 to {count}")
    return sorted({n - 1 for n in numbers})


def anki_edits_command(
    argv: list[str], store: Store, download: Callable[[str], bytes] = _download
) -> int:
    parser = argparse.ArgumentParser(prog="main.py anki-edits")
    default = store.repo_dir / DECK_FOLDER / "deck.json"
    parser.add_argument("export", type=Path, nargs="?", default=default)
    parser.add_argument("--base", type=Path, help="deck.json of the release")
    parser.add_argument("--apply", metavar="all|1,3", help="write these edits")
    args = parser.parse_args(argv)
    try:
        deck = json.loads(args.export.read_text(encoding="utf-8"))
        names = _names(store.repo_dir, deck)
        release = _release(store.repo_dir, deck, args.base, names, download)
        export = read_deck(deck, names)
    except (OSError, ValueError, KeyError) as e:
        print(f"cannot compare: {e}. Give the deck.json of the release with --base.")
        return 1
    found = find_edits(
        release, export, store.view()[1], names.language if names else None
    )
    if not found.edits and not found.questions:
        print("No edits.")
        return 0
    for number, edit in enumerate(found.edits, start=1):
        _show(f"{number}.", edit)
    if found.questions:
        print("\nDecide these by hand, they are never applied:")
        for question in found.questions:
            _show("  *", question)
    if args.apply is None:
        return 0
    ops = [found.edits[i].op for i in _chosen(args.apply, len(found.edits))]
    try:
        result = store.write(Changeset(ops=ops))
    except FilesInvalidError as e:
        print("The data files have errors:")
        _print_errors(list(e.errors))
        return 1
    if isinstance(result, Errors):
        print("\nNothing is written:")
        for error in result.errors:
            print(f"  [{error.code}] {error.field}: {error.message}")
        return 1
    print(f"\n{len(ops)} edits written.")
    return 0
