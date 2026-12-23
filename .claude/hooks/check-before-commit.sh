#!/usr/bin/env bash
# PreToolUse hook: block `jj commit` / `jj squash` / `git commit` unless all checks pass.
command=$(python3 -c 'import json, sys; print(json.load(sys.stdin)["tool_input"].get("command", ""))')
if grep -Eq '(^|[;&|(])[[:space:]]*(jj[[:space:]]([^;&|]*[[:space:]])?(commit|squash)|git[[:space:]]([^;&|]*[[:space:]])?commit)([[:space:]]|$)' <<<"$command"; then
  if ! output=$(cd "$CLAUDE_PROJECT_DIR" && uv run main.py check 2>&1); then
    echo "$output" >&2
    exit 2
  fi
fi
