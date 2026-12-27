"""Reads from git for which English text each translation was made."""

import logging
import subprocess
import threading
from pathlib import Path, PurePosixPath

from uh.codec import NOTES_FOLDER, TRANSLATIONS_FOLDER, decode_notes
from uh.model import LANGUAGES, Dataset, Language
from uh.translations import Texts, texts_of

log = logging.getLogger(__name__)
DATA = "src/data/"
TIMEOUT_SECONDS = 60


class History:
    def __init__(self, repo_dir: Path) -> None:
        self._repo_dir = repo_dir
        self._lock = threading.Lock()
        self._head = ""
        self._texts: dict[Language, Texts] = {k: {} for k in LANGUAGES}

    def committed(self, language: Language) -> Texts:
        """Empty without git, so that nothing counts as old."""
        with self._lock:
            try:
                head = self._git("rev-parse", "HEAD").decode().strip()
                if head != self._head:
                    self._texts, self._head = self._read(), head
            except (OSError, subprocess.SubprocessError) as e:
                log.warning("no git history of the translations: %s", e)
            return self._texts[language]

    def _read(self) -> dict[Language, Texts]:
        commits = self._commits()
        blobs = {b: None for files in commits for b in files.values() if b}
        contents = self._contents(list(blobs))
        out: dict[Language, Texts] = {k: {} for k in LANGUAGES}
        now: dict[str, str] = {}
        for files in commits:
            now |= files
            for stem in {PurePosixPath(name).stem for name in files}:
                for language in LANGUAGES:
                    names = f"{NOTES_FOLDER}{stem}.json", _translation(stem, language)
                    # Before the first translation there is nothing to remember.
                    if now.get(names[1]):
                        there = {n: contents[now[n]] for n in names if now.get(n)}
                        _add(out[language], decode_notes(there), language)
        return out

    def _commits(self) -> list[dict[str, str]]:
        """The files that each commit changed, with their new content or nothing."""
        folders = [f"{DATA}{NOTES_FOLDER}", f"{DATA}{TRANSLATIONS_FOLDER}"]
        how = ("--first-parent", "-m", "--reverse", "--raw", "--no-abbrev")
        text = self._git(
            "log",
            *how,
            "--no-renames",
            "--format=tformat:commit",
            "HEAD",
            "--",
            *folders,
        )
        out: list[dict[str, str]] = []
        for line in text.decode().splitlines():
            if line == "commit":
                out.append({})
            elif line:
                meta, path = line.split("\t")
                blob = "" if meta.endswith("D") else meta.split()[3]
                out[-1][path.removeprefix(DATA)] = blob
        return out

    def _contents(self, blobs: list[str]) -> dict[str, bytes]:
        data = self._git("cat-file", "--batch", stdin="\n".join(blobs).encode())
        out: dict[str, bytes] = {}
        at = 0
        while at < len(data):
            end = data.index(b"\n", at)
            blob, _, size = data[at:end].decode().split()
            out[blob] = data[end + 1 : end + 1 + int(size)]
            at = end + 2 + int(size)
        return out

    def _git(self, *args: str, stdin: bytes = b"") -> bytes:
        return subprocess.run(
            ["git", *args],
            cwd=self._repo_dir,
            input=stdin,
            capture_output=True,
            check=True,
            timeout=TIMEOUT_SECONDS,
        ).stdout


def _translation(stem: str, language: Language) -> str:
    return f"{TRANSLATIONS_FOLDER}{language}/{stem}.json"


def _add(known: Texts, note: Dataset, language: Language) -> None:
    for place, text in texts_of(note, language):
        before = known.get(place)
        # An English text that comes later is the translation, so nothing is old.
        if before is None or not before.english or before.translated != text.translated:
            known[place] = text
