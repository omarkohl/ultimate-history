"""Test an exported .apkg: what a new user and a user of an old release get.

Usage: check_apkg.py <new .apkg> <old .apkg>...
Usage: check_apkg.py --language de [--beside <other .apkg>] <new .apkg> [<old .apkg>...]

`--beside` is the file of a deck in another language, for a user who has both.
"""

import argparse
import sys
import tempfile
import time
from collections import Counter
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path
from typing import Any, NamedTuple

from anki import import_export_pb2 as pb
from anki.collection import (
    Collection,
    DeckIdLimit,
    ExportAnkiPackageOptions,
    ImportAnkiPackageOptions,
    ImportAnkiPackageRequest,
)

from uh.app import create_store
from uh.crowdanki import deck_of
from uh.model import LANGUAGES

SHOWN = 5
NEXT = " (next release)"
Schedule = dict[tuple[str, str], tuple[int, int]]


class Content(NamedTuple):
    note_type: str
    fields: dict[str, str]
    tags: list[str]


Notes = dict[str, Content]


def source_notes(deck: dict[str, Any]) -> Notes:
    types = {m["crowdanki_uuid"]: m for m in deck["note_models"]}
    out: Notes = {}
    for note in deck["notes"]:
        kind = types[note["note_model_uuid"]]
        names = [f["name"] for f in kind["flds"]]
        fields = dict(zip(names, note["fields"], strict=True))
        out[note["guid"]] = Content(kind["name"], fields, sorted(note["tags"]))
    return out


def notes_of(col: Collection) -> Notes:
    notes = [col.get_note(i) for i in col.find_notes("")]
    return {
        n.guid: Content(n.note_type()["name"], dict(n.items()), sorted(n.tags))
        for n in notes
    }


def label(note: Content) -> str:
    return next(iter(note.fields.values()))[:60]


@contextmanager
def collection(file: Path, *, schedule: bool = False) -> Iterator[Collection]:
    with tempfile.TemporaryDirectory(prefix="uh-apkg-") as folder:
        col = Collection(str(Path(folder, "collection.anki2")))
        try:
            import_file(col, file, schedule=schedule)
            yield col
        finally:
            col.close()


def import_file(
    col: Collection, file: Path, *, upgrade_steps: bool = False, schedule: bool = False
) -> None:
    options = ImportAnkiPackageOptions(
        merge_notetypes=upgrade_steps, with_scheduling=schedule
    )
    if upgrade_steps:
        options.update_notes = pb.IMPORT_ANKI_PACKAGE_UPDATE_CONDITION_ALWAYS
    path = str(file.resolve())
    col.import_anki_package(
        ImportAnkiPackageRequest(package_path=path, options=options)
    )
    col.models._clear_cache()


def learn_all(col: Collection) -> None:
    for i, card_id in enumerate(col.find_cards("")):
        card = col.get_card(card_id)
        card.type, card.queue, card.ivl, card.due = 2, 2, 10 + i, 100 + i
        col.update_card(card)


def schedule_of(col: Collection) -> Schedule:
    out: Schedule = {}
    for card in (col.get_card(i) for i in col.find_cards("is:review")):
        cloze = card.note_type()["type"] == 1
        name = f"cloze {card.ord}" if cloze else card.template()["name"]
        out[card.note().guid, name] = (card.ivl, card.due)
    return out


def write_next_release(release: Path, out: Path) -> Notes:
    """A release with the same note types and a change in every note."""
    with collection(release) as col:
        for note_id in col.find_notes(""):
            note = col.get_note(note_id)
            note.fields[-1] += NEXT
            col.update_note(note)
        # A real next release is newer than the import of this one.
        col.db.execute("update notes set mod = ?", int(time.time()) + 3600)
        deck_id = next(d for d in col.decks.all_names_and_ids() if d.id != 1).id
        col.export_anki_package(
            out_path=str(out),
            limit=DeckIdLimit(deck_id),
            options=ExportAnkiPackageOptions(legacy=True),
        )
        return notes_of(col)


class Report:
    def __init__(self) -> None:
        self.failed = False

    def result(self, name: str, problems: list[str], note: str = "") -> None:
        self.failed |= bool(problems)
        print(f"  {name}: {'FAILED' if problems else 'OK'}{note}")
        for problem in problems:
            print(f"    {problem}")


def differences(col: Collection, want: Notes) -> list[str]:
    have = notes_of(col)
    missing = [label(n) for g, n in want.items() if g not in have]
    other = [label(n) for g, n in want.items() if g in have and have[g] != n]
    return [
        *some("Missing notes", missing),
        *some("Not equal to the source", other),
    ]


def some(text: str, names: list[str]) -> list[str]:
    more = ", …" if len(names) > SHOWN else ""
    return [f"{text} ({len(names)}): {', '.join(names[:SHOWN])}{more}"][: len(names)]


def lost(before: Schedule, after: Schedule) -> list[str]:
    count = sum(after.get(card) != value for card, value in before.items())
    return [f"{count} of {len(before)} cards lost their learning progress"][:count]


def empty_cards(col: Collection) -> str:
    ids = [i for n in col.get_empty_cards().notes for i in n.card_ids]
    names = Counter(col.get_card(i).template()["name"] for i in ids)
    return ", ".join(f"{count} empty cards {name!r}" for name, count in names.items())


def check_new_user(report: Report, new: Path, want: Notes, media: list[str]) -> None:
    with collection(new, schedule=True) as col:
        problems = differences(col, want)
        extra = [n for g, n in notes_of(col).items() if g not in want]
        problems += some("Not in the source", [label(n) for n in extra])
        pictures = {p.name for p in Path(col.media.dir()).iterdir()}
        problems += some("Missing pictures", [m for m in media if m not in pictures])
        if learned := len(col.find_cards("-is:new")):
            problems.append(f"{learned} cards have a schedule: export without it")
        if empty := empty_cards(col):
            problems.append(empty)
        report.result("New user", problems, f", {len(want)} notes")


def check_update(
    report: Report, old: Path, new: Path, following: tuple[Path, Notes], want: Notes
) -> None:
    with collection(old) as col:
        learn_all(col)
        before, known = schedule_of(col), notes_of(col)
        print(f"User of {old} ({len(known)} notes, {len(before)} cards)")
        import_file(col, new)
        stale = differences(col, want)
        print(f"  Normal import: {'does not update all' if stale else 'updates all'}")
        for text in [*stale, *lost(before, schedule_of(col))]:
            print(f"    {text}")

    with collection(old) as col:
        learn_all(col)
        import_file(col, new, upgrade_steps=True)
        problems = differences(col, want) + lost(before, schedule_of(col))
        report.result("Upgrade steps", problems)
        if empty := empty_cards(col):
            print(f"    {empty}")
        deleted = [label(n) for g, n in known.items() if g not in want]
        for text in some("Deleted notes, name them in the release notes", deleted):
            print(f"    {text}")
        file, changed = following
        import_file(col, file)
        problems = differences(col, changed) + lost(before, schedule_of(col))
        report.result("Then a normal import of the next release", problems)


def check_beside(report: Report, other: Path, new: Path, want: Notes) -> None:
    with collection(other) as col:
        learn_all(col)
        before, known = schedule_of(col), notes_of(col)
        import_file(col, new)
        problems = differences(col, {**known, **want}) + lost(before, schedule_of(col))
        shared = [label(n) for g, n in want.items() if g in known]
        problems += some("Notes with the same GUID", shared)
        report.result(f"Next to {other.name}", problems)


def main() -> None:
    parser = argparse.ArgumentParser(prog="check-apkg")
    parser.add_argument("--language", choices=LANGUAGES)
    parser.add_argument("--beside", type=Path, metavar="APKG")
    parser.add_argument("files", type=Path, nargs="+", metavar="apkg")
    args = parser.parse_args()
    files, beside = args.files, [args.beside] if args.beside else []
    if len(files) < 2 and not args.language:
        parser.error("give the new file and at least one old file")
    if absent := [str(f) for f in [*files, *beside] if not f.is_file()]:
        sys.exit(f"No such file: {', '.join(absent)}")
    new, *old_files = files
    deck = deck_of(create_store(Path.cwd()), args.language)
    want = source_notes(deck)
    report = Report()
    print(f"Test of {new}")
    check_new_user(report, new, want, deck["media_files"])
    if report.failed:
        sys.exit(1)
    for other in beside:
        check_beside(report, other, new, want)
    with tempfile.TemporaryDirectory(prefix="uh-apkg-") as folder:
        file = Path(folder, "next.apkg")
        following = (file, write_next_release(new, file))
        for old in old_files:
            check_update(report, old, new, following, want)
    sys.exit(report.failed)


if __name__ == "__main__":
    main()
