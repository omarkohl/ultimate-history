#!/usr/bin/env bash
# PreToolUse hook: block `jj commit` / `jj squash` / `git commit` unless the checks pass.
# A `jj commit` or `jj squash` that changes only data needs only `validate`, one that changes only docs
# the link test, and one that also changes the version of the deck `check-release`.
command=$(python3 -c 'import json, sys; print(json.load(sys.stdin)["tool_input"].get("command", ""))')
runs() { grep -Eq "(^|[;&|(])[[:space:]]*$1([[:space:]]|\$)" <<<"$command"; }
jj='jj[[:space:]]([^;&|]*[[:space:]])?'
if runs "(${jj}(commit|squash)|git[[:space:]]([^;&|]*[[:space:]])?commit)"; then
  target=(check)
  # `jj diff` shows the working copy, so it says nothing about a squash of another revision.
  if runs "${jj}(commit|squash)" && ! grep -Eq 'squash([[:space:]][^;&|]*)?[[:space:]](-r|-f|--revision|--from)' <<<"$command"; then
    if changed=$(cd "$CLAUDE_PROJECT_DIR" && jj diff --name-only 2>/dev/null) && [ -z "$changed" ]; then
      echo "Nothing to commit yet. This hook runs before the command: edit first, then commit in a separate command." >&2
      exit 2
    fi
    only() { [ -n "$changed" ] && ! grep -Evq "$1" <<<"$changed"; }
    if only '^src/(data|media)/'; then
      target=(validate)
    elif only '^docs/|\.md$'; then
      target=(test --no-cov -n 0 tests/test_repo_hygiene.py -k markdown_links)
    elif only '^docs/|\.md$|^src/headers/description\.html$'; then
      target=(check-release)
    fi
  fi
  if ! output=$(cd "$CLAUDE_PROJECT_DIR" && uv run main.py "${target[@]}" 2>&1); then
    echo "$output" >&2
    exit 2
  fi
fi
