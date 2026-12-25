# ADR 002: Local Web App with CSV Write-Through

* **Status:** Accepted; the CSV files and brain-brew are replaced by [ADR 005](005-json-files-drafts-and-feedback.md)
* **Date:** 2026-10
* **Supersedes:** [ADR 001](001-neo4j-for-graph-storage.md)
* **Details:** [Design: Replace Neo4j with a Local Web App](../design/webapp.md)

## Context

Neo4j (AuraDB + Bloom) works, but:

- The external service, credentials and manual CSV ↔ Neo4j sync add friction. Forgetting a
  sync step loses data.
- Bloom is OK, but not tailored to this data (fast editing, keyboard, Anki constraints).
- The data is tiny (~200 notes, ~860 relations). A graph database is overkill.

Main flow: coding agents change data. Humans review, edit and explore.

## Decision

Replace Neo4j with a small web app in this repo:

- **Storage:** the CSV files in git are always canonical. Every write goes to the files at
  once (write-through). The server keeps the data in memory and an in-memory SQLite index
  for read-only SQL. It reloads when the files change on disk. Review of all edits
  (agent or human) is `jj diff`.
- **Backend:** Python, FastAPI, stdlib `sqlite3`. All writes go through atomic, validated
  changesets with an `actor` and per-note versions.
- **Agent interface:** HTTP API, discovered via `/openapi.json`.
- **Frontend:** React + TypeScript SPA, keyboard-first. Node is required to run it.
- **Relations:** unlimited. An `important` flag selects max 5 per type for Anki.
  Important relations stay in the note CSV columns; others go to `src/data/relation_extra.csv`.
  Relations use GUIDs internally, so renames propagate.
- **brain-brew:** run as a subprocess (its CLI uses global state), only in "Sync".
- **Graph views:** graphology as the client graph model, own SVG and HTML for rendering (the
  libraries were tried, design §7.1).

## Alternatives Considered

- **Session SQLite DB** (canonical during a session, explicit Reload/Save): edits are not
  in `jj diff` until Save, so agent edits have no review path. Needs a dirty flag and
  guards against lost edits. Write-through needs neither: the server checks the files
  before each write, and the CLI does not write while the server runs.
- **SQLite as the only canonical store:** breaks Excel/Anki PRs (import + merge needed);
  binary diffs if committed.
- **CLI as the primary agent interface:** HTTP is more future-proof for a hosted version, and
  agents know REST well. A thin CLI over HTTP stays possible.
- **brain-brew as a library:** argparse, singleton `FileManager`, global logging config.
  Risky in a long-running server.
- **Cytoscape.js as the only graph library:** best all-rounder, but rich card nodes are
  harder to make beautiful. The prototype confirmed this.

## Consequences

### Positive

- No external service, no credentials, no manual sync scripts.
- Files are always current: `jj diff` shows every edit, nothing can be lost in a cache.
- UI and API tailored to the data model and Anki constraints.
- Any number of relations can be recorded; curation for Anki is explicit.
- Hosted multi-user version stays possible (changesets with actor, versions, HTTP-only UI).

### Negative

- Custom code to maintain (backend, frontend, CSV codec) instead of an off-the-shelf tool.
- Node toolchain needed for the UI.
- Each edit writes files, so the working copy changes while agents and humans work.
  Many small edits make one diff, not a history (use `jj` for checkpoints).
- Invalid files (merge conflict, bad Excel edit) block writes until fixed.
- Source of truth for a hosted version was left open; decided in [ADR 003](003-hosted-version.md).
