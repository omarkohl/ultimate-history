#!/usr/bin/env bash
# SessionStart: while a run is active, print the run rules and state, so the
# orchestrator can resume after /clear or compaction.
cd "$CLAUDE_PROJECT_DIR" || exit 0
[ -f .claude/run/ACTIVE ] || exit 0
cat .claude/AUTONOMOUS-RUNS.md
echo
cat .claude/run/PLAN.md
echo
cat .claude/run/PROGRESS.md 2>/dev/null
exit 0
