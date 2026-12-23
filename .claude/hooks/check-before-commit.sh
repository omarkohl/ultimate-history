#!/usr/bin/env bash
# PreToolUse hook: block `jj commit` / `jj squash` / `git commit` unless all checks pass.
# A `jj commit` that changes only data (src/data, src/media) needs only `validate`.
command=$(python3 -c 'import json, sys; print(json.load(sys.stdin)["tool_input"].get("command", ""))')
if grep -Eq '(^|[;&|(])[[:space:]]*(jj[[:space:]]([^;&|]*[[:space:]])?(commit|squash)|git[[:space:]]([^;&|]*[[:space:]])?commit)([[:space:]]|$)' <<<"$command"; then
  target=check
  if grep -Eq '(^|[;&|(])[[:space:]]*jj[[:space:]]([^;&|]*[[:space:]])?commit([[:space:]]|$)' <<<"$command"; then
    changed=$(cd "$CLAUDE_PROJECT_DIR" && jj diff --name-only 2>/dev/null)
    if [ -n "$changed" ] && ! grep -Evq '^src/(data|media)/' <<<"$changed"; then
      target=validate
    fi
  fi
  if ! output=$(cd "$CLAUDE_PROJECT_DIR" && uv run main.py "$target" 2>&1); then
    echo "$output" >&2
    exit 2
  fi
fi
