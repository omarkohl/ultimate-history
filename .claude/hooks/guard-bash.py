"""PreToolUse(Bash): during a run, Claude pushes nothing and opens no PRs."""

import json
import os
import re
import sys
from pathlib import Path

command = json.load(sys.stdin).get("tool_input", {}).get("command", "")
project = Path(os.environ.get("CLAUDE_PROJECT_DIR", "."))

pushes = re.search(r"\b(git\s+push|jj\s+git\s+push)\b", command)
prs = re.search(r"\bgh\s+pr\s+(create|edit|merge)\b", command)

if (project / ".claude" / "run" / "ACTIVE").exists() and (pushes or prs):
    print(
        json.dumps(
            {
                "hookSpecificOutput": {
                    "hookEventName": "PreToolUse",
                    "permissionDecision": "deny",
                    "permissionDecisionReason": (
                        "No push and no PR during a run (.claude/AUTONOMOUS-RUNS.md). "
                        "Ask the user; they can run it with the ! prefix."
                    ),
                }
            }
        )
    )
