"""PostToolUse(Edit|Write): format touched Python files, so `check` stays green."""

import json
import os
import subprocess
import sys
from pathlib import Path

file = json.load(sys.stdin).get("tool_input", {}).get("file_path", "")
project = Path(os.environ.get("CLAUDE_PROJECT_DIR", ".")).resolve()

if file.endswith(".py") and Path(file).resolve().is_relative_to(project):
    subprocess.run(
        ["uv", "run", "ruff", "format", "--quiet", file],
        cwd=project,
        check=False,
        capture_output=True,
    )
