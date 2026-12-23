# Progress

## Decisions

- style: web UI styled by CSS only (tokens, light/dark via prefers-color-scheme, blue accent, dense list rows); no markup changes.
- 3.2: no unchecked undo mode. A refused inverse (e.g. undoing the fix of an invalid note) shows its errors and is dropped from the stack; the user fixes by hand. Reversible later.
- 3.2: relation and picture inverse ops carry no `version`, so undo can overwrite a later agent edit of that relation or picture (only update_note/delete_note are guarded).
- 1.3: the TID251 `banned-api` rule moved to 1.11 (legacy CSV writers exist until then; no per-file ignore).
- 1.3: `version` is a method of `Dataset`, not `Note`: the hash needs the outgoing relations.
- 1.3: `decode` requires all six files (incl. `relation_extra.csv`, added header-only) and returns `LoadErrors` with `{file, row, column, code, message}`.
- 1.3: architecture test layer table lists only existing modules; later steps add theirs.

- 1.4: auto-fix reuses the codec: `decode(files, repair=True)` accepts a date mismatch or a single fuzzy name match (>= 0.8), then `encode` writes canonical form. Image rename skips when the target name exists.
- 1.4: file I/O of `main.py validate` lives in `uh/cli.py` (adapter); option `--repo DIR` exists for tests.
- 1.4: the "free Anki slots" curation report is not in `validate`; it belongs to `/api/validate` (1.8).
- 1.4: `main.py validate` is tested per rule in a parametrized test. `too_many_in_anki`, `unknown_note` and `bad_target_type` cannot occur in files (5 columns, typed columns), so only the domain tests cover them.
- 1.5: `create_note` has an optional `guid` (needed by the inverse of `delete_note`). `upload_id` must end in `.jpg`, `.jpeg` or `.png` (the store names uploads that way in 1.6).
- 1.5: the inverse is built from the diff before/after, with versions of the state it applies to. Pictures are reversible: a media action that deletes or overwrites a file has `keep_as`; the store (1.6) must save that file as upload `keep_as` first, and the inverse `set_picture` uses it as `upload_id`.
- 1.5: after a changeset, only errors of touched notes are reported, so old problems elsewhere do not block it. `duplicate_picture` is a new data rule in `validate_data`.
- 1.5: `validation.validate` split into `validate_data` (no media) and media checks; `pydantic` added as dependency.
- 1.6: `Store.write` raises `FilesInvalidError` when data files do not load (API maps it to 409 `files_invalid`); changeset errors, including `version_conflict` and `unknown_upload`, are returned as `Errors`.
- 1.6: `refresh` watches the six data files only (not media). Writes first call `refresh`. A write moves the upload into `src/media`; `keep_as` files stay in `.cache/uploads/`.
- 1.6: media writes are staged (copies and temp files), CSVs are replaced, then old files are removed; a failure cleans the temp files. Renames go through temp names (swaps are safe) and a rename onto an unrelated existing file is refused (`media_conflict`). Upload limit: 10 MB.
- 1.7: `index` sits below `store` in the layer table (the store builds it), unlike the order in design §4. Every statement except SELECT (reads, functions, recursion) is denied, so all PRAGMAs are refused.
- 1.7: a query that returns more than 10000 rows is an error ("add LIMIT"), values are capped at 10 MB (`setlimit`), `fts3_tokenizer` and `load_extension` are refused by name.
- 1.8: one commit. Layer order is domain, index, store, api (`api`, `middleware`), cli, app; `serve` lives in `uh/app.py` because only the root may import both uvicorn and the API.
- 1.8: status codes: 409 for `version_conflict`, `has_incoming_relations`, `media_conflict` and `files_invalid`; 404 for unknown path ids; 413 for oversized bodies; 422 for other errors. `DELETE /api/notes/{id}` takes `?version=` and `?force=`. `/api/validate` also lists notes with free Anki slots and extra relations. Body caps: 1 MB JSON, 10 MB uploads.
- 1.8: `GET /api/notes` matches all words of `q` in name, question or text (substring, case-insensitive); `tag` also matches child tags.
- 1.8: `httpx2` (not `httpx`) is the dev dependency for `TestClient`, as the installed starlette asks for.

- 1.8: `serve` stops open SSE connections after 2 s on shutdown (`timeout_graceful_shutdown`). The snapshot ETag has a per-start id. BLOB values from `/api/query` are returned as hex.
- 1.9: `sync`/`import_anki` take the `Store` (repo dir from `store.repo_dir`); `Store.locked()` and `Store.canonicalize()` added. Sync sits between `store` and `api` in the layers. Validation errors give 200 `{errors}`; a failing brain-brew run gives 500 `sync_failed`. `main.py sync` prints errors and exits 1. `/api/status` `last_sync` holds the last sync result (time, ok, error count, message; in memory). Brain-brew has a 600 s timeout; timeout and start failure become `SyncError`. `canonicalize` writes only when files load, and a loadable dataset has all six files, so it cannot create stray files.
- 2.1: `typescript` is 6.0.3, not 7.x: typescript-eslint 8.72 supports `<6.1.0` only. `openapi-typescript` asks for TS 5, so `overrides` in `package.json` maps it to the root version.
- 2.1: `main.py check` has a `web` target (`npm ci` + `npm run check`). CI has own jobs `web` and `generated-api` (runs `gen-api`, fails on a diff). Node 22 in CI.
- 2.1: `web/test/depcruise.test.ts` proves each dependency-cruiser rule on fixtures in `web/test/fixtures/depcruise/`.
- 2.1: `ensure_ui_built` (in `uh/app.py`) exits with a hint to use `--no-ui` when `npm` is missing.
- 2.2: `/api/snapshot` now documents `SnapshotOut` in OpenAPI (`responses=`), so the client types come from the schema. Optimistic prediction covers update, delete, set/delete relation by guid; create, pictures and `ref` ops wait for the server snapshot. `zustand` 5.0.15 (August 2026).
- 2.3: the key table lists all keys of design section 7, but only `Ctrl+K`, `/`, `j`, `k`, `1`-`4`, `?` and `Esc` do something now; the rest are wired in 2.4-2.7. The list filter is client-side and searches name, question and text, like `GET /api/notes`. Component tests are left to the Playwright step (2.7). `fuse.js` 7.5.0.
- 2.4: one field is edited at a time (button -> input/textarea, saved with the version read when editing started, so a concurrent change gives `version_conflict`). Values are trimmed before sending. Tags use a native `datalist` and save at once; `n` shows a create form in the detail pane. Delete uses `force` when incoming relations exist, after a confirm dialog that names their number. The HTML preview is a sandboxed `iframe`. Picture fields wait for 2.6.
- 2.5: the "In Anki" heading shows slots per target type (`3/5 persons, 1/5 events`), as the limit is per type. The free-slot hint counts only "Other" relations whose target type has a free slot. "Create reverse" sends an empty description; edit it in place afterwards. Relation saves and tag saves share one queue. An open field editor keeps the version from its start, so a relation change meanwhile gives a visible `version_conflict` on save.
- 2.5: relation errors are kept per operation (row, add form, reverse) and cleared by the next success of the same operation, so parallel saves do not hide each other. A toggle keeps focus on its star.
- 2.5: verified in headless Chromium against `serve` on a temp copy: palette, `r`, add with reverse, `a` toggle, full-slot error, description edit, remove, create reverse.
- 2.6: alt text is sent with the upload (`set_picture` `alt`), as in design section 6; a new picture clears the old alt unless the field is filled. Remove picture has no confirm (the file stays in `.cache/uploads`). The store got `submit` for non-changeset requests. Ctrl+V is ignored in inputs, with text on the clipboard and with a dialog open.
- 2.6: verified in headless Chromium against `serve` on a temp copy: file picker, drop (jpg replaces png), paste, alt save, gif refused, reminder shown and gone after filling the source, remove.

- 2.7: `main.py test-e2e` runs `tools/e2e.py`: builds the UI, copies the repo (without `.git`, `.venv`, `.claude`) to a temp dir, symlinks `node_modules`, starts `serve` there on a free port and runs Playwright with `E2E_URL`/`E2E_REPO`. It is the last target of `check`; CI has its own job (`playwright install --with-deps chromium`). Tests seed notes through the API (names `E2E ...`), then navigate by palette; one worker, shared server.
- 2.7: a `version_conflict` while a field editor is open is shown inside that editor (`splitErrors` got `conflictField`); found by the E2E test, which first failed because the message appeared above the fields.
- 2.7: status bar = `/api/status` (file errors, last sync) + the validation errors of the last run (20 shown). It refreshes on every snapshot revision. Header buttons "Sync" and "Import Anki edits", palette actions, `Ctrl+S`.
- 2.7: speed budget on real data (211 notes), headless Chromium: `j`/`k` median 8 ms (max 25); save of a field median 86-108 ms (max 116), server `Store.write` alone about 5 ms. Before, 144-167 ms: the editor waited for the snapshot refetch. Now a field save answers on the write result (`apply(..., {early: true})`); the prediction plus the new version from the result stay shown until the snapshot arrives. `speed.spec.ts` asserts the medians (50 / 200 ms).

## For review

- 4.1: `cytoscape` 3.34.3 (7 Sep 2026); 3.34.4 is under 2 weeks old, so it is not used.

- 2.7: `@playwright/test` 1.64.0 (7 Oct, exactly 2 weeks old).

- 2.1: very new npm releases (under 2 weeks, pinned in `web/package-lock.json`): vite 8.3.5 (21 Oct), react and react-dom 19.3.1 (20 Oct), eslint-plugin-react-hooks 7.1.1 (20 Oct), typescript-eslint 8.72.0 (21 Oct), vitest and @vitest/coverage-v8 5.0.5 (15 Oct), dependency-cruiser 18.7.0 (19 Oct), eslint 10.13.0, prettier 3.9.10.

- 1.8: fastapi, starlette, uvicorn and httpx2 are very new releases. `uv.lock` pins the exact versions; review them before relying on them.

- 1.6: `typings/brain_brew/` holds a local type stub (`generate_anki_guid() -> str`, as in brain-brew) with `mypy_path = "typings"`, so mypy strict can check `uh/app.py`.

- 1.5: store contract for 1.6: `MediaAction.keep_as` (see Decisions) is needed for undo of picture changes.

- 1.3: TID251 ban on `csv.writer` is deferred to 1.11, so until then nothing enforces `uh.codec.encode` as the only CSV writer.

## Questions


- 2.6: editing the alt of an existing picture without re-uploading needs an `update_note` field (API contract change).

- 2.5: server messages for relation errors contain the raw GUID (`'Kr=AP_djuP' already has 5 in_anki person relations`); the API could use the note title.

- 1.10: `/api/status` could return the repo path, so an agent can check that the server belongs to its checkout (the skill now only says to pick a port per checkout).

- 1.6: test that `dry_run` writes nothing (files, media, uploads).

- 3.2: add a version (or expected old value) to the `set_relation`, `delete_relation`, `set_picture` and `remove_picture` inverse ops in `uh/changeset.py`, to guard undo against later edits (server change).

## Blocked

- 4.1: Waiting for user decision: React Flow or Cytoscape for the explore view; how to run both prototypes; the comparison. I did not choose.
  - Run: `uv run main.py serve`, open `http://127.0.0.1:8765/#/explore/flow` or `#/explore/cytoscape`
    (link "Explore" in the header; the two links on the page switch library). Same layout code for both
    (`web/src/lib/timeline.ts`: x = year, lanes by greedy packing, tested). Read only; nothing is written.
  - Data: 204 nodes (persons and events with a date), 855 edges. 124 persons, 80 events. Most dates are
    1750-1920, so lanes stack to about 50 rows. Notes before 1600 stand at the left edge. This is a
    layout problem, not a library problem: both need tuning (scale, lanes by tag or type, zoom level).
  - Measured (headless Chromium, 1400x800, one machine, one run, by an ad-hoc script that is not committed; the "ready" timers start at different points: React Flow at first render of the component, Cytoscape at the start of the effect that creates the instance, so compare them only roughly):
    - Ready (render to 2 frames): React Flow 523 ms, Cytoscape 356 ms.
    - Zoom and pan with 20 wheel steps, 60 drag moves, 20 wheel steps: both median 16.7 ms per frame.
      React Flow p95 33 ms, max 67 ms. Cytoscape p95 17 ms, max 33 ms. React Flow has 4895 DOM nodes
      (`onlyRenderVisibleElements` on); Cytoscape has 38 (one canvas).
    - Bundle (minified, gzip): React Flow 178 kB (57 kB), shared with the neighborhood graph, so no new
      cost. Cytoscape 437 kB (137 kB), a lazy chunk, new cost (cytoscape 3.34.3).
  - Layout fit: both take preset positions, so both fit. React Flow: cards are React components (name,
    dates, known for, later a portrait), easy to style. Cytoscape: boxes with a text label only; a portrait
    needs background images or a plugin. Cytoscape has graph algorithms; graphology already gives us those.
  - Keyboard and screen reader: React Flow nodes are focusable (one Tab stop per node, 204); Enter only
    selects, it does not open the note (needs own handler). Cytoscape is one canvas: no accessible
    nodes. I added a keyboard handler (arrows step through nodes, Enter opens the note, live region names
    the node); the same handler would work for React Flow.
  - Both: click on a node opens the note. Not tested: 2,000 nodes (design 7.1 expects maybe that later).
  - Difference: Cytoscape recreates its instance when the snapshot changes (React Flow updates in place), so a live revision resets zoom and pan there.
