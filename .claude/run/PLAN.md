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

### 2.1 Frontend guardrails — `chore: web app scaffold with strict checks`

- [x] `web/`: Vite + React + TypeScript (npm). `tsconfig` `strict`,
      `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`.
- [x] ESLint `typescript-eslint` `strictTypeChecked` + `react-hooks`, all rules errors,
      `--max-warnings 0`; per-line disables need `-- reason`
      (`eslint-comments/require-description`). Prettier. Vitest, coverage 90 % on
      `web/src/lib/**`.
- [x] dependency-cruiser: no cycles; `src/lib/**` does not import React or components;
      only `src/lib/api.ts` imports the generated API types; each rule with a reason and
      shown to fail on a sample.
- [x] Generated artifacts committed: `main.py gen-api` writes `web/openapi.json` (from
      `app.openapi()`, no server needed) and `web/src/lib/api-types.ts`
      (`openapi-typescript`). CI job regenerates and fails on a diff.
- [x] npm scripts `check` / `fix`; `main.py check` and CI run `npm ci` + `npm run check`
      (own CI job). Dependabot adds `npm`.
- [x] `serve` builds the SPA when needed (design §4) and serves `web/dist`; Vite dev
      server proxies `/api` and `/media`. `web/node_modules`, `web/dist` gitignored.

### 2.2 Data layer — `feat(web): snapshot store with live updates`

- [x] `lib/api.ts` typed client; `lib/store.ts` (zustand): snapshot, indexes by id/type,
      optimistic changeset with rollback, SSE refetch when revision is newer.
- [x] Vitest: optimistic apply, rollback, revision handling.

### 2.3 Navigation — `feat(web): list, palette and keyboard navigation`

- [x] Layout (list · detail · graph placeholder), hash routes `#/note/<id>`.
- [x] `lib/keymap.ts` (table of design §7, `?` help) with Vitest.
- [x] List per type, filters, `j`/`k`/`1`–`4`; command palette with fuse.js.

### 2.4 Editor — `feat(web): edit note fields`

- [x] Inline field edit, HTML textarea + preview, tags with vocabulary autocomplete,
      `n` new note, delete with confirm. Inline server errors.

### 2.5 Relations — `feat(web): relations editor with Anki curation`

- [x] Groups "In Anki (n/5)" / "Other", star + `a` toggle, autocomplete target,
      description, reverse toggle, incoming relations with jump and "create reverse",
      free-slot hint.

### 2.6 Pictures — `feat(web): picture upload and paste`

- [x] Drop, file picker, `Ctrl+V`; alt field; `source & license` reminder.

### 2.7 Actions, status, E2E — `feat(web): sync, Anki import and status bar`

- [ ] Sync (`Ctrl+S`), Import Anki edits, status bar (file errors, last validation).
- [ ] Playwright (own CI job, `main.py test-e2e`, part of `check`): server on a temp copy;
      open a note via the palette, edit a field, see it in the file. Semantic locators
      only, navigation by clicks/keys, no URLs with ids. Also cover the editor in a browser:
      a stale save shows the conflict inside the open editor, two quick tag adds keep both,
      the delete dialog traps Tab and ignores global keys, focus goes to the list after a delete.
- [ ] Check the speed budget (design §7) on real data.

---

## Phase 3: UI v1.1

- [ ] 3.1 `feat(web): neighborhood graph` — graphology model from snapshot, React Flow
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
