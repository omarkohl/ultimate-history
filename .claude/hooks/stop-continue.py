"""Stop: while a run has open steps and no Blocked entry, nudge once to go on.

A second stop in a row (stop_hook_active) always ends the turn, so this cannot loop.
"""

import json
import os
import re
import sys
from pathlib import Path

if json.load(sys.stdin).get("stop_hook_active"):
    sys.exit(0)

run = Path(os.environ.get("CLAUDE_PROJECT_DIR", ".")) / ".claude" / "run"
if not (run / "ACTIVE").exists():
    sys.exit(0)


def read(name: str) -> str:
    return (run / name).read_text() if (run / name).exists() else ""


blocked = re.search(
    r"^## Blocked[ \t]*\n(?:[ \t]*\n)*[ \t]*[^#\s]", read("PROGRESS.md"), re.M
)
has_open_step = re.search(r"^\s*- \[ \]", read("PLAN.md"), re.M)

if has_open_step and not blocked:
    print(
        json.dumps(
            {
                "decision": "block",
                "reason": (
                    'PLAN.md has open steps and PROGRESS.md has no "## Blocked" entry. '
                    "Continue with the next step. If you cannot, write the reason "
                    'under "## Blocked" in PROGRESS.md, commit, then stop.'
                ),
            }
        )
    )
