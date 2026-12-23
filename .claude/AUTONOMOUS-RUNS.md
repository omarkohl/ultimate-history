# Autonomous runs

Rules for Claude when it works through a multi-step plan without the user. Local sessions only.
A run is active while `.claude/run/ACTIVE` exists (not committed). Hooks in `.claude/hooks/` block
pushes, keep the run going and print this file and the run state at session start.

`CLAUDE.md` holds the everyday rules; this file adds the run rules.

## Starting a run

1. Copy `.claude/run-template/` to `.claude/run/`. Fill in `PLAN.md` with the user: goal, what to
   read first, decisions settled, and numbered steps with `- [ ]` boxes.
2. Each step is one commit that does one thing, end-to-end from the user's view. `main` must stay
   usable after every step.
3. The last step deletes `.claude/run/` in its own commit.
4. The user starts the run: create `.claude/run/ACTIVE`.

## Orchestration

The main session is the orchestrator. Per step:

1. Hand the first open step to the `implementer` agent. Reuse the same instance across steps.
2. Hand the resulting commit to a **fresh** `reviewer` agent.
3. Send the review to the implementer. It fixes or rejects each finding and squashes the fix in.
4. Go on with the next step. Stop only when all steps are ticked or a blocker is under
   `## Blocked`.

## Plan upkeep

- Do the steps in order. Read only the current step and the docs it cites.
- Tick the step in `PLAN.md` in the commit of the step.
- When the last step of a phase is done, replace the phase's steps with one line
  `Done: <summary> (see jj log)`, in the same commit. The plan stays short.

## Checks

`uv run main.py check` must pass before every commit. The commit hook runs it. Never weaken a
check (see `CLAUDE.md`).

## Commits

- Use `jj`. Conventional commits, short, focus on **why**. Subject at most 72 characters, body
  lines at most 80; check with `uv run main.py commit-messages`.
- Review the diff with `jj diff` before you report done.
- Never push, open PRs or merge. The guard hook enforces this. Ask the user.

## Decisions

When PLAN.md, the code and the docs do not settle a question:

1. If it is reversible and local to the step, take the simplest option that fits the codebase and
   note it under `## Decisions` in PROGRESS.md.
2. If it changes a decision of the design doc, the data format, the API contract or a later step,
   do not guess: write it under `## Blocked`, commit, stop.

## PROGRESS.md

Sections: `## Decisions`, `## For review` (things the user must look at), `## Questions` (unrelated
findings, open choices), `## Blocked`. Keep `## Blocked` empty unless the run cannot go on. The next
step is the first open box in PLAN.md; the log is `jj log`.
