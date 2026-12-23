import argparse
import os
from pathlib import Path

from uh.store import DATA_FILES, Store
from uh.sync import SyncError, sync
from uh.validation import Error, FixResult, autofix, check_files


def _print_errors(errors: list[Error]) -> None:
    for e in errors:
        where = f"{e.field} (note {e.guid!r})" if e.guid else e.field
        print(f"  [{e.code}] {where}: {e.message}")


def validate_command(argv: list[str], default_repo: Path) -> int:
    parser = argparse.ArgumentParser(prog="main.py validate")
    parser.add_argument("--auto-fix", action="store_true")
    parser.add_argument("--repo", type=Path, default=default_repo)
    args = parser.parse_args(argv)
    data_dir = args.repo / "src" / "data"
    media_dir = args.repo / "src" / "media"

    def load() -> tuple[dict[str, bytes], list[str]]:
        files = {
            n: (data_dir / n).read_bytes()
            for n in DATA_FILES
            if (data_dir / n).exists()
        }
        media = sorted(p.name for p in media_dir.iterdir() if p.is_file())
        return files, media

    files, media = load()
    if args.auto_fix:
        fixed = autofix(files, media)
        if isinstance(fixed, FixResult):
            for name, content in fixed.files.items():
                if files.get(name) != content:
                    temp = data_dir / f".{name}.tmp"
                    temp.write_bytes(content)
                    os.replace(temp, data_dir / name)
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
    return 0
