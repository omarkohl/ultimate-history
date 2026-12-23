# Run plan: local web app

Goal: replace Neo4j with a local web app, as in [the design](../../docs/design/webapp.md)
([ADR 002](../../docs/adr/002-local-webapp-csv-write-through.md)). The design doc holds the
decisions; this file holds the steps. If they disagree, the design doc wins. A step that needs a
change of a design decision goes under `## Blocked`.

Read first: `.claude/AUTONOMOUS-RUNS.md`, `docs/development.md`. Per step: only the design sections
(§n) it names. Read the full design doc only if the step is not clear without it.

## Settled

- The permanent rules are in `.claude/CLAUDE.md`.
- A step that adds a module adds it to the layer table of the architecture test (design §4) in the
  same commit.
- Tests use the real `src/data/` read-only (golden test) or small fixtures with obviously fake
  content (`Test Person A`). Never add or change real historical content in this run.
- Tests that write files use a temp dir. No test writes to the repo.
- Keep code small and plain. No speculative features, no interfaces with one implementation. Match
  the names in the design doc.

## Phase 0: Guardrails

Done: strict ruff/mypy/pytest, `main.py check`, CI, commit hook, agent rules in
`.claude/CLAUDE.md` (see jj log).

---

## Phase 1: Core + API

Done: tag vocabulary, dates, codec, validation, changesets, store, SQL index, HTTP API,
sync, agent skill, Neo4j removal (see jj log).

---

## Phase 2: UI v1

Done: web scaffold with strict checks, snapshot store, list/palette/keymap, field editor,
relations, pictures, sync/import/status bar, Playwright E2E (see jj log).

---

## Phase 3: UI v1.1

- [x] 3.1 `feat(web): neighborhood graph` — graphology model from snapshot, React Flow
      1-hop view, click / `g` + arrows to navigate.
- [ ] 3.2 `feat(web): undo` — stack of `inverse` ops from changeset results, `u` key.

## Phase 4: Explore view

- [ ] 4.1 Prototype time-axis view with real data in React Flow and Cytoscape.js
      (design §7.1). Show both to the user; record the decision in the design doc.
- [ ] 4.2 Plan the explore view tasks here after the decision.

---

## Finish

- [ ] F **Finish**: summary and the "For review" list in PROGRESS.md, then delete `.claude/run/` in
      its own commit.
