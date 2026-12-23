# Implementation Plan: Local Web App

Plan for [Design: Replace Neo4j with a Local Web App](webapp.md) ([ADR 002](../adr/002-local-webapp-csv-write-through.md)).
The design doc holds the decisions; this file holds the steps. If they disagree, the
design doc wins. Stop and ask the user before you change a decision.

## How to use this plan

1. Read *Rules for agents* (below).
2. Do the first task that is not done. Do not read other tasks.
3. Read only the design doc sections that the task names (§n). Read the full design doc
   only if the task is not clear without it.
4. When the last task of a phase is done, replace the phase's tasks with one line:
   `Done: <summary> (see jj log)`. Do this in the commit of that last task.

## Rules for agents

The permanent rules go into `.claude/CLAUDE.md` in task 0.3; follow them. In addition, for
this plan:

- Do the tasks in order. One task = one `jj` commit. Tick the task's boxes in this file in
  the same commit.
- A task that adds a module adds it to the layer table of the architecture test (design
  §4) in the same commit.
- Docs that describe changed behavior (`docs/development.md`, the skill, the design doc)
  change in the same commit.
- **Historical data:** tests use the real `src/data/` read-only (golden test) or small
  fixtures with obviously fake content (`Test Person A`). Never add or change real
  historical content as part of this plan.
- Tests that write files use a temp dir. No test writes to the repo.
- Keep code small and plain. No speculative features, no interfaces with one
  implementation. Match the names in the design doc.

---

## Phase 0: Guardrails

State today: no tests, no CI, no type checker, ruff with default rules only (passes),
no hooks, `.claude/settings.json` gitignored. `main.py validate` passes.
Strict ruff rules find ~54 issues in the legacy scripts (most auto-fixable) and ~87 in
the three Neo4j scripts.

### 0.1 Python checks — `chore: strict Python lint, types and tests`

- [x] Dev dependencies: `pytest`, `pytest-cov`, `mypy`.
- [x] Ruff in `pyproject.toml`: `select = ["E", "F", "W", "I", "B", "UP", "SIM", "RUF",
      "PT", "N", "TID"]`, `ignore = ["RUF001", "RUF002", "RUF003"]` (the data uses `–`
      on purpose). Every rule is an error.
- [x] Fix all findings in the legacy scripts (`tools/`, `rename_images.py`). Only
      exemption: the three Neo4j scripts, excluded by name with the comment
      "deleted in task 1.11". Check that the exclusion matches exactly those three files.
- [x] mypy: `strict = true`, `files = ["uh", "tests", "main.py"]`.
- [x] pytest: `testpaths = ["tests"]`, `--strict-markers`,
      `--cov=uh --cov-branch --cov-fail-under=90`.
- [x] `uh/__init__.py` (empty), `tests/test_smoke.py`. Type-annotate `main.py`.

Done when: format check, lint, mypy and pytest pass.

### 0.2 One command, everywhere — `chore: check targets, CI, commit gate`

- [ ] `main.py` targets: `format`, `format-check`, `lint`, `typecheck`, `test`,
      `validate`, `fix` (format + lint fix), and `check` = all checks in order, stop on
      the first failure, print which target failed. Later phases add web targets to
      `check`.
- [ ] Tests that enumerate repo files:
  - [ ] every relative link in a tracked `*.md` file points to an existing file.
  - [ ] every `noqa` / `type: ignore` has a reason in the same comment (choose a format
        that ruff and mypy still parse; prove it with a sample).
- [ ] `.github/workflows/check.yml`: on push and pull request; `uv sync --locked`; one
      job per target (`format-check`, `lint`, `typecheck`, `test`, `validate`), each
      `uv run main.py <target>`.
- [ ] `.github/dependabot.yml`: ecosystems `uv` and `github-actions` (Phase 2 adds `npm`),
      daily, one group for all dependencies, cooldown 7 days. Every ignore or pin has a
      comment with the blocking issue.
- [ ] `.claude/hooks/check-before-commit.sh`: reads the hook JSON from stdin; if the Bash
      command starts with `jj commit` or `jj squash`, runs `uv run main.py check`; on
      failure prints the output to stderr and exits 2 (blocks the commit).
- [ ] Remove `.claude/settings.json` from `.gitignore`. Register the hook in it as
      `PreToolUse` (matcher `Bash`) and commit the file.
- [ ] `docs/development.md` "Checks" section: the targets, and how to run one test
      (`uv run pytest tests/test_x.py`, `::test_name`, `-k name`).

Done when: a deliberate lint error makes `check` fail and the hook block `jj commit`;
a broken doc link and a `noqa` without reason each fail `test`.

### 0.3 Agent instructions — `docs: agent rules as an index in CLAUDE.md`

Rewrite `.claude/CLAUDE.md` as a short index (keep its current content). Add:

- [ ] Gate: `uv run main.py check` must pass before every commit. Never weaken a check to
      pass it (no new suppression, skip, xfail, lowered threshold, removed rule or deleted
      test) without the user's approval. Suppressions are per line, with a reason.
- [ ] TDD, mandatory: write the test, run it and **read the failure output** (it must fail
      for the expected reason), write the minimum code, run it green, refactor without
      changing the test. Exceptions: pure styling, refactors already covered.
- [ ] Tests: behavior through public entry points (store, HTTP API), real files in a temp
      dir, factories with minimal valid notes. Unit tests only for parsers. A test that
      breaks on an internal rename with no visible change is a bad test. No assertions on
      calls of internal helpers. No shared state between tests.
- [ ] Comments: at most one per ~50 new lines, two lines each; these are limits, not
      targets. Zero is normal. Delete test: cover the comment; if the code says the same,
      delete it. Forbidden: comments that narrate code, docstrings that repeat types.
- [ ] Commits: self-review the diff (`jj diff`) before you report done. Never push without
      explicit permission, each time.
- [ ] Docs, ADRs and the skill change in the same commit as the behavior they describe.
- [ ] These rules override consistency with surrounding (legacy) code.
- [ ] Links: design doc, ADRs, `docs/development.md` (checks, one test, workflow).

---

## Phase 1: Core + API

### 1.1 Tag vocabulary — `feat: tag vocabulary in tags.csv`

- [ ] `src/data/tags.csv` (`name`, `description`): every tag allowed by `CONTRIBUTING.md`,
      written out (regions + sub-regions, `Prehistory`, `4th_Millennium_BCE`, every century
      `30th_Century_BCE` … `21st_Century`, themes). Descriptions copied from
      `CONTRIBUTING.md`, empty where it has none. Sorted by name.
- [ ] Test: every tag used in `src/data/` is in the vocabulary.
- [ ] `CONTRIBUTING.md`: replace the tag tables with a link to the file; keep the rules.

### 1.2 Dates and references — `feat: parse dates and relation references`

- [ ] `uh/dates.py`: `year_of(raw) -> int | None` for the formats in design §5; error for
      others. Unit tests for each format, incl. `c. 1,700,000 BCE`, empty, invalid.
- [ ] `uh/references.py`: parse and format `Name (dates): description`, names with
      parentheses, empty description. Port the behavior of `tools/utils.py`
      `parse_reference` / `format_reference`, tests first.

### 1.3 Model, codec, architecture test — `feat: CSV codec with byte-identical round trip`

- [ ] `uh/model.py`: dataclasses `Note` (fields of design §5), `Relation`, `Tag`,
      `Dataset`. `Note.version` (design §6). `note_id(guid)` / `guid_of(id)` (base64url).
- [ ] `uh/codec.py` (pure): `decode(files: dict[str, bytes]) -> Dataset | LoadErrors` and
      `encode(dataset) -> dict[str, bytes]`:
  - [ ] tolerant read (BOM, CRLF, minimal quoting); unknown columns are errors.
  - [ ] canonical write: project CSV settings, rows sorted by 2nd column
        (`str.lower`), references sorted by target name (lower), tags `", "` sorted,
        personal fields empty.
  - [ ] picture cell ↔ `picture` + `picture_alt` (design §5).
  - [ ] references resolved to GUIDs by type + name, dates must match; all errors
        collected; fuzzy "did you mean" suggestion (≥ 0.8).
  - [ ] `relation_extra.csv` (design §5.1): empty `source guid` resolution, labels, sort,
        duplicate and dangling-source errors. Create the file with header only.
- [ ] Golden test: `encode(decode(files of src/data))` equals the bytes on disk.
- [ ] Ruff `banned-api` (TID251): `csv.writer`, `csv.DictWriter` with the message "Write
      CSV through uh.codec.encode (canonical format, design §5)". The codec's own use is
      one exempted line with a reason.
- [ ] `tests/test_architecture.py`: rules from the layer table (design §4) as
      `(from, forbidden imports, reason)`, using `ast` on `uh/`. Domain may not import
      `os`, `pathlib`, `io`, `subprocess`, `sqlite3`, `random`, `time`, `datetime`,
      `fastapi`, `uvicorn`, `brain_brew` or any adapter. No import cycles inside `uh`.
      The failure message names the rule and the reason. Each rule has a test that shows
      it fails on a violating sample. Each layer's module list must match existing files.

### 1.4 Validation — `feat: all data rules in one place`

- [ ] `uh/validation.py` (pure): `validate(dataset, media_files) -> list[Error]` with every
      rule of design §5 and the image rules of design §4. Error = `{note guid, field,
      code, message}`.
- [ ] Canonical check: file bytes vs `encode(decode())`, per file.
- [ ] `--auto-fix`: canonical write, unambiguous reference fixes, image renames
      (design §4). Never creates notes.
- [ ] `main.py validate [--auto-fix]` uses `uh` only. Delete `tools/validate_format.py`,
      `tools/validate_references.py`, `tools/validate_images.py`.
- [ ] Integration tests through `main.py validate` on temp dirs (one per rule, pass and
      fail); real data passes.

### 1.5 Changesets — `feat: atomic changesets`

- [ ] `uh/changeset.py` (pure): Pydantic models for the ops (design §6), `NoteRef`
      (`guid` | `ref`), `apply(dataset, changeset, new_guid) -> Result | Errors`.
      `new_guid` is passed in.
- [ ] Result includes media actions (write / delete / rename) for pictures; no I/O.
- [ ] Tests through `apply` (the domain entry point; the store tests in 1.6 repeat the key
      cases end to end): all-or-nothing, all errors at once with op index, `dry_run`,
      `ref`, version conflict, `in_anki` default/limit, `reverse_description`, delete with
      incoming relations (`force`), rename keeps relations, `inverse` for every op
      (enumerating test: apply + inverse = original).

### 1.6 Store and composition root — `feat: write-through file store`

- [ ] `uh/store.py`: `Store(repo_dir)`: load on start, `refresh()` by `(mtime_ns, size)`,
      `file_errors`, lock, `write(changeset, actor)` as in design §3; temp files +
      `os.replace`; only touched files written; uploads in `.cache/uploads/`.
- [ ] `uh/app.py`: builds `Store` with `generate_anki_guid`; later also the API.
- [ ] `.cache/` in `.gitignore`.
- [ ] Integration tests on a temp dir: edit appears in the file, external edit reloaded,
      invalid file blocks writes and recovers, picture write/replace/rename, untouched
      files keep their bytes, 409 on stale version.

### 1.7 SQL index — `feat: read-only SQL index`

- [ ] `uh/index.py`: in-memory SQLite (schema of design §5) from a `Dataset`;
      `query(sql)` with authorizer (read + functions only) and 1 s progress limit.
      Store rebuilds it after every load and write.
- [ ] Tests: recursive CTE works; `INSERT`, `ATTACH`, write `PRAGMA` refused; endless
      query stopped.

### 1.8 HTTP API and `serve` — `feat: HTTP API for agents`

- [ ] Dependencies: `fastapi`, `uvicorn`, `python-multipart`.
- [ ] `uh/api.py`: endpoints of design §6 except sync/import-anki; one error shape; `id`
      path params; refresh before each request; ETag on snapshot; SSE.
- [ ] Middleware: Host check, Origin check for non-GET (design §4 Security).
- [ ] `main.py serve [--port] [--no-ui]`, `UH_PORT`, bind `127.0.0.1`.
- [ ] Integration tests with `TestClient` on a temp dir, results checked through read
      endpoints. Enumerating test: every non-GET route refuses a foreign `Origin`.
- [ ] Every op in `/openapi.json` has an example.

### 1.9 Sync — `feat: sync and Anki import through the app`

- [ ] `uh/sync.py`: `sync()` and `import_anki()` (design §3), brain-brew as subprocess,
      under the store lock.
- [ ] `POST /api/sync`, `POST /api/import-anki`; `main.py sync` uses `uh.sync`.
- [ ] Test: real sync on a temp copy; files canonical and valid afterwards. No skip.

### 1.10 Agent skill — `feat: entity-manager skill uses the HTTP API`

- [ ] Rewrite `.claude/skills/entity-manager/SKILL.md`: start server if needed (port per
      checkout), search by name, read a note, one changeset that creates a person with
      relations (`ref`), dry run first, errors and 409, `in_anki` curation, SQL examples,
      review with `jj diff`. Keep the accuracy rules of the current skill. Show one bad and
      one good request, each with a one-line reason.
- [ ] Manual end-to-end check with a fake note on a scratch `jj` change, then abandon it.

### 1.11 Remove Neo4j and legacy tools — `refactor: remove Neo4j`

- [ ] Delete the Neo4j scripts and their ruff exclusion, `tools/utils.py`,
      `tools/model.py`, `tools/validation_common.py`, `tools/list_relationships.py`,
      `rename_images.py`; remove `neo4j`, `python-dotenv`. `main.py list-relationships`
      removed (use `/api/query`).
- [ ] `docs/development.md`: replace Neo4j sections with the app workflow (design §3).
- [ ] `CHANGELOG.md`, "Development" section: one bullet.
- [ ] `grep -ri neo4j` finds only ADRs, design doc, changelog history and the `.env`
      rule in `.claude/CLAUDE.md`.

---

## Phase 2: UI v1

### 2.1 Frontend guardrails — `chore: web app scaffold with strict checks`

- [ ] `web/`: Vite + React + TypeScript (npm). `tsconfig` `strict`,
      `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`.
- [ ] ESLint `typescript-eslint` `strictTypeChecked` + `react-hooks`, all rules errors,
      `--max-warnings 0`; per-line disables need `-- reason`
      (`eslint-comments/require-description`). Prettier. Vitest, coverage 90 % on
      `web/src/lib/**`.
- [ ] dependency-cruiser: no cycles; `src/lib/**` does not import React or components;
      only `src/lib/api.ts` imports the generated API types; each rule with a reason and
      shown to fail on a sample.
- [ ] Generated artifacts committed: `main.py gen-api` writes `web/openapi.json` (from
      `app.openapi()`, no server needed) and `web/src/lib/api-types.ts`
      (`openapi-typescript`). CI job regenerates and fails on a diff.
- [ ] npm scripts `check` / `fix`; `main.py check` and CI run `npm ci` + `npm run check`
      (own CI job). Dependabot adds `npm`.
- [ ] `serve` builds the SPA when needed (design §4) and serves `web/dist`; Vite dev
      server proxies `/api` and `/media`. `web/node_modules`, `web/dist` gitignored.

### 2.2 Data layer — `feat(web): snapshot store with live updates`

- [ ] `lib/api.ts` typed client; `lib/store.ts` (zustand): snapshot, indexes by id/type,
      optimistic changeset with rollback, SSE refetch when revision is newer.
- [ ] Vitest: optimistic apply, rollback, revision handling.

### 2.3 Navigation — `feat(web): list, palette and keyboard navigation`

- [ ] Layout (list · detail · graph placeholder), hash routes `#/note/<id>`.
- [ ] `lib/keymap.ts` (table of design §7, `?` help) with Vitest.
- [ ] List per type, filters, `j`/`k`/`1`–`4`; command palette with fuse.js.

### 2.4 Editor — `feat(web): edit note fields`

- [ ] Inline field edit, HTML textarea + preview, tags with vocabulary autocomplete,
      `n` new note, delete with confirm. Inline server errors.

### 2.5 Relations — `feat(web): relations editor with Anki curation`

- [ ] Groups "In Anki (n/5)" / "Other", star + `a` toggle, autocomplete target,
      description, reverse toggle, incoming relations with jump and "create reverse",
      free-slot hint.

### 2.6 Pictures — `feat(web): picture upload and paste`

- [ ] Drop, file picker, `Ctrl+V`; alt field; `source & license` reminder.

### 2.7 Actions, status, E2E — `feat(web): sync, Anki import and status bar`

- [ ] Sync (`Ctrl+S`), Import Anki edits, status bar (file errors, last validation).
- [ ] Playwright (own CI job, `main.py test-e2e`, part of `check`): server on a temp copy;
      open a note via the palette, edit a field, see it in the file. Semantic locators
      only, navigation by clicks/keys, no URLs with ids.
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
