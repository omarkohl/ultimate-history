"""Check the messages of the commits in a git range (default: not on origin/main)."""

import re
import subprocess
import sys

TYPES = (
    "build",
    "chore",
    "ci",
    "data",
    "docs",
    "feat",
    "fix",
    "perf",
    "refactor",
    "revert",
    "style",
    "test",
)
SUBJECT = re.compile(rf"({'|'.join(TYPES)})(\([^()\s]+\))?!?: \S.*")
SUBJECT_MAX = 72
BODY_MAX = 80
DEPENDABOT = "49699333+dependabot[bot]@users.noreply.github.com"


def problems(message: str) -> list[str]:
    subject, *rest = message.rstrip("\n").split("\n")
    found = []
    if not SUBJECT.fullmatch(subject):
        found.append(
            f"subject is not '<type>(<scope>): <text>', type: {' '.join(TYPES)}"
        )
    if len(subject) > SUBJECT_MAX:
        found.append(f"subject has {len(subject)} characters, max {SUBJECT_MAX}")
    if rest and rest[0]:
        found.append("no empty line after the subject")
    for number, line in enumerate(rest, start=2):
        # One long word, for example a URL, cannot be wrapped.
        if len(line) > BODY_MAX and " " in line.strip():
            found.append(f"line {number} has {len(line)} characters, max {BODY_MAX}")
    return found


def main(argv: list[str]) -> int:
    commits = argv[0] if argv else "origin/main..HEAD"
    log = subprocess.run(
        ["git", "log", "-z", "--no-merges", "--format=%h%x01%ae%x01%B", commits, "--"],
        capture_output=True,
        encoding="utf-8",
        check=False,
    )
    if log.returncode != 0:
        print(log.stderr.strip(), file=sys.stderr)
        return 2
    bad = checked = 0
    for record in filter(None, log.stdout.split("\0")):
        commit, author, message = record.split("\x01", 2)
        if author == DEPENDABOT:
            continue
        checked += 1
        if found := problems(message):
            bad += 1
            print(f"{commit} {message.splitlines()[0] if message.strip() else ''}")
            for problem in found:
                print(f"  {problem}")
    print(f"{checked} commit message(s) checked, {bad} bad.")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
