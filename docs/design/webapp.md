# Design: Replace Neo4j with a Local Web App

* **Status:** Accepted ([ADR 002](../adr/002-local-webapp-csv-write-through.md))
* **Date:** 2026-10-20
* **Supersedes:** [ADR 001](../adr/001-neo4j-for-graph-storage.md)

## 1. Goals

1. Remove Neo4j (AuraDB, Bloom, `neo4j` dependency, `.env` credentials).
2. Give coding agents a precise, safe interface to change data. This is the main flow.
3. Give humans a fast, keyboard-driven UI to view and edit data.
   No CLI needed except to start the server.
4. Record all relations, not only the 5 per type that Anki can show.
5. Later: a beautiful UI to explore the history graph (§7.1).
6. Edits made in Anki (CrowdAnki) must stay possible.
7. Do not block a later hosted, multi-user version.

### Non-goals (v1)

- Hosting, accounts, permissions (added later, §9).
- Anki card preview. Image editing (crop, resize).
- Replacing brain-brew or the CrowdAnki build. (Later decided: [ADR 005](../adr/005-json-files-drafts-and-feedback.md).)

## 2. Context

Facts that drive this design:

- **The data is tiny.** 124 persons, 80 events, 5 QA, 2 cloze, 863 relations, 4.8 MB media.
  Even 50× growth fits in memory in the browser.
- **The CSV files of that time were canonical and fully deterministic.** Rows are sorted by the second column
  (case-insensitive, no ties today), references are sorted by name, tags are sorted
  (`tools/validate_format.py`). So CSV output can be generated from a set of notes and
  relations with no extra ordering data.
- **Relations are stored as text, not IDs.** A cell looks like
  `Otto von Bismarck (1815–1898): mediated at Congress of Berlin`.
  A rename breaks links today; `validate_references.py` repairs them afterwards.
  All 863 cells regenerate byte-identically from the target's current name and dates.
  8 cells have no description (QA → event).
- **Fixed slots in Anki.** Max 5 related persons, 5 related events and 5 related periods per note (Anki note
  fields). This is an Anki limit, not a data limit (§5.1).
- **Relations are directed.** A→B and B→A are separate, each with its own description.
- **The Neo4j sync was manual** (`csv_to_neo4j` overwrites, `neo4j_to_csv` exports).
  Forgetting a step loses data. This is part of the current friction.

## 3. Key decision: write-through to files

**Decision:** the source is one JSON file per note (§5.2, [ADR 005](../adr/005-json-files-drafts-and-feedback.md)),
always in canonical form. Each changeset is validated, then written
to the files at once. The server holds the data in memory (domain objects + an in-memory
SQLite index) and reloads it when the files change.

Workflow:

```
jj git fetch && jj rebase -o main
uv run main.py serve          # edits via web UI and coding agents, each one written to the files
jj diff                       # review (agent edits too)
                              # "Sync" in the UI (or `main.py sync`): write build/ + validate
jj commit … && jj git push
```

- **Write path:** `apply(changeset, actor)` → check files (reload if changed) → check
  versions → validate on a copy → write the touched files (temp file + `os.replace`) and
  media → swap in the new state → rebuild SQLite index → bump `revision` → SSE event.
  A global lock makes writes serial.
- **External changes** (rebase, editor, `anki-edits --apply`, `validate --auto-fix`): before each
  request the server compares `(mtime_ns, size)` of the data files with its last load. If
  they differ, it reloads. Writes always re-check under the lock.
- **Invalid files** (merge conflict, broken reference, bad edit by hand): reload fails. The
  server keeps the last good state for reads, reports the errors in `/api/status` and the
  UI, and refuses writes (`409 files_invalid`) until the files are fixed (by hand or with
  `validate --auto-fix`).
- **Canonical output:** a write rewrites each touched file in canonical form. If a file was
  not canonical before (edit by hand), the diff also shows that normalization.
- **Sync** (UI action, `POST /api/sync`, `main.py sync`): canonicalize all files (load + write), write `build/Ultimate_History/` for CrowdAnki and one folder for each other language, then validate. Shows the
  validation result.
- **Edits made in Anki** (`main.py anki-edits`): the difference between a CrowdAnki export and its release, as
  changeset operations. A person chooses the ones to write. The server reloads by itself.
- The CLI (`main.py`) never writes data files while the server runs, except `sync`,
  `anki-edits --apply` and `validate --auto-fix`. The server sees their changes and reloads.
  A write that races one of them can be lost; this is accepted (single user, rare).

Rejected:

- **Session SQLite DB** (explicit Reload/Save): no review path for agent edits before Save,
  dirty flag and guards needed against lost edits.
- **SQLite committed to git:** binary diffs, no merge.

## 4. Architecture

```
  ┌────────────┐  ┌──────────────────────┐
  │ React SPA  │  │ Coding agent         │
  │ (browser)  │  │ curl / optional CLI  │
  └─────┬──────┘  └──────────┬───────────┘
        │  HTTP/JSON + SSE   │ HTTP/JSON (OpenAPI)
  ┌─────▼────────────────────▼──────┐      ┌──────────────────────────┐
  │ FastAPI (127.0.0.1 only)        │      │ main.py validate / sync  │
  └───────────────┬─────────────────┘      └────────────┬─────────────┘
  ┌───────────────▼─────────────────────────────────────▼────────────┐
  │ Domain core: model, validation, changesets                        │
  ├───────────────────────────────────────────────────────────────────┤
  │ Store: in-memory state, file check, write │ Codec     │ SQL index │
  └───────────────────────────────────────────────────────────────────┘
                    src/data/, src/media/
```

- **One domain core.** All writes go through one function: `apply(changeset, actor)`.
- **Layers, dependencies point inward only** (checked by an architecture test, §11):

  | Layer | Modules | May import |
  |---|---|---|
  | domain (pure) | `model`, `dates`, `references`, `codec`, `validation`, `changeset`, `cards`, `anki_edits`, `translations`, `localize` | domain, stdlib without I/O, `pydantic` |
  | adapters, lowest first | `index` (SQLite), `store` (files; builds the index) and `note_models` (Anki templates), `languages` (names and texts of the other decks), `crowdanki` (writes the deck), `sync`, `history` and `publish` (git), `feedback` and `drafts` (one SQLite file), `mail` (SMTP), `digest` (one mail for many messages), `api` with `auth` and `middleware` (HTTP), `cli` and `health` | domain, other adapters below them |
  | composition root | `app` | everything |

  The domain does no I/O and reads no clock, randomness or environment. The codec
  converts `bytes ↔ Dataset`; the store reads and writes the files. The GUID generator
  is passed in by `app`. No interfaces ("ports") for adapters with one implementation.
- **Python package** `uh/` at the repo root (`src/` is taken by deck data).
- **One place for data rules.** The checks of `tools/validate_*.py` move into `uh`:
  - format → canonical check: the file bytes must equal the codec output.
  - references → codec load errors, with a fuzzy "did you mean" suggestion.
    `validate --auto-fix` applies only unambiguous fixes (one fuzzy match ≥ 0.8, or a
    date mismatch). It never creates notes (the old `create_missing_*` invented stubs).
  - images → missing file, wrong file name, unreferenced file. The store passes the media
    file list into the pure check. `--auto-fix` renames files.
- Delete: `tools/` except `bump_version.py`, `rename_images.py` (rule is in `uh`),
  `neo4j` and `python-dotenv` dependencies, Neo4j sections of `docs/development.md`.
  `list_relationships.py` is replaced by `/api/query`.
- Rewrite `.claude/skills/entity-manager` for the HTTP API.

### Stack

- Backend: Python 3.15, FastAPI, Pydantic, uvicorn, stdlib `sqlite3` (no ORM).
  FastAPI gives an OpenAPI schema for free: typed frontend client and agent-readable docs.
- Texts of the app: one catalog for each language in `web/src/lib/messages/`. `en.ts` sets the keys, so
  `tsc` fails if another language misses one. Components call `messages()`; a change of the language renders the app
  again. Errors of the server are translated by their `code`. The first language is that of `?lang=` (the
  decks link with it), the last choice, or that of the browser.
- One choice of the language is for the app and the notes. The snapshot has the English texts and all translations;
  `web/src/lib/content.ts` makes the notes that the lists, the search, the timeline and the graph show. An
  editor sees, writes and changes only the text in that language, also in new notes and relations. A text that is
  not there is shown in English, else in any other language.
  To compare languages is another task: the section "Translations" of a note, closed until an editor opens it,
  has each text next to the same text in another language, first English. `/api/translations/{language}` tells
  which texts are missing or old, for the marks in this section and for the menu "To do". Filters and data have the English tags only.
- Frontend (`web/`): React + TypeScript + Vite, npm. `openapi-typescript` for API types,
  zustand for state, fuse.js for fuzzy search, own SVG/HTML for the graph views
  (§7.1). No component library in v1.
- `uv run main.py serve` starts the server on `127.0.0.1:8765` and serves the built SPA.
  `--port` (or `UH_PORT`) allows one server per checkout, for agents in parallel
  worktrees. `--no-ui` skips the SPA (for agents without Node).

React is justified here (keyboard-heavy editing, graph view, live updates). It adds a Node
toolchain. **Decision:** Node is required to run the UI; `serve` runs `npm ci` if
`web/node_modules` is missing and `npm run build` if `web/dist` is missing or older than
the sources. The API works without Node.

### Security (local server that writes files)

- Bind `127.0.0.1` only.
- Reject requests whose `Host` is not `127.0.0.1:<port>` or `localhost:<port>`
  (DNS rebinding).
- Reject non-GET requests with an `Origin` header that is not the server's own origin
  (CSRF from other websites). `curl` sends no `Origin`.

## 5. Data model

Domain model (Python dataclasses), mirrored into the SQLite index:

```sql
note(
  guid TEXT PRIMARY KEY,           -- Anki GUID, stable identity
  type TEXT CHECK (type IN ('person','event','qa','cloze')),
  name TEXT,                       -- person/event
  known_for TEXT, summary TEXT,    -- person / event
  date_start TEXT, date_end TEXT,  -- raw strings: "c. 1760", "1,700,000 BCE"
  year_start INT, year_end INT,    -- derived, for sort and range queries
  picture TEXT,                    -- filename only, not <img> HTML
  picture_alt TEXT,                -- alt text of the <img>, if any
  question TEXT, answer TEXT, text TEXT,
  notes TEXT, source_license TEXT,
  version TEXT                     -- content hash, see §6
)
relation(source_guid, target_guid, description,   -- description may be empty
         important BOOLEAN,         -- selected for the Anki note (max 5 per type)
         one_way BOOLEAN,         -- no reverse relation is needed (§5.1)
         PRIMARY KEY (source_guid, target_guid))
note_tag(guid, tag)
tag(name PRIMARY KEY, description) -- vocabulary, from src/data/tags.json
```

- **Relations use GUIDs,** in the files as the ID of the target. The text for Anki
  (`Name (dates): description`) comes from the target's *current* name and dates, so a rename or a
  corrected date changes one file. A reference that does not resolve makes the files invalid (§3).
- Persons and events can be targets. QA and cloze can only be sources.
- **Dates:** `1815`, `June 1815`, `18 June 1815`, each also with ` BCE`, and
  with `c. ` if the last part is an estimate (`c. 1760`, `c. June 1815`, `c. 1,700,000 BCE`), or empty. Any other format is a validation error. `year_*` = integer, BCE
  negative. One field holds the best known precision, so Anki needs no new field and learners no
  schema change. How precise an answer must be is the learner's choice; the date cards say so.
  Relation cells use only the years (`Battle of Waterloo (1815)`): shorter, and a more exact date does
  not change the cells of other notes. "End before start" compares only the precision that both have,
  without an estimated day or month. No "A or B" format: one field is one answer, so the less supported
  date goes into `notes`.
- **Validation in the domain** (rejects the changeset): max 5 person + 5 event relations
  with `important` (no limit on others),
  no self-relation, target exists and has the right type, ≥1 Region and ≥1 Period tag,
  no tag twice, only the HTML tags `br`, `b`, `strong`, `i`, `em`, `sub`, `sup`, `ul`, `ol`, `li` and
  `<a href="http(s)://…">` without other attributes (Anki runs scripts in cards), tags in the vocabulary (`tag` table), valid cloze syntax, a name (QA: question), no duplicate name, `known for`
  or `summary` (as `validate_format.py`), no leading/trailing whitespace, valid dates, no end before
  the start. A name or description that cannot be read back from a relation cell in Anki (for example an
  undated event `A: B`) is refused, also when the change is in the target note:
  `anki-edits` reads these cells.
- **Period tags follow from the dates:** each century of an event, and of a person from the age of 20.
  A fixed rule, because "active period" was a different choice for each note. `/api/validate` reports
  differences; they are not errors, so a date can change without its tags in the same changeset.
- **Tag vocabulary** is in `src/data/tags.json` (name: description). It lists every allowed tag explicitly, parents included
  (`UH::Region::Europe` is in use). Descriptions come from `CONTRIBUTING.md` only.
  Validation, UI autocomplete and `/api/tags` use it. `CONTRIBUTING.md` links to the file.
  New tags still need a GitHub issue first.
- **Named periods** are notes of their own type
  ([ADR 004](../adr/004-periods-are-notes.md)). They need a region tag, a start and a source, but no Period
  tag. An empty end means "until today".
- Personal fields are not modelled. The deck has them empty.
- Round-trip rule: load then write must give byte-identical files for the current
  `src/data/`. A golden test enforces it.
- New notes get a GUID like the ones of Anki (`new_anki_guid` in `app`).
- **Pictures:** the files have `picture` (file name) and `picture_alt` as plain text. The deck gets
  `<img alt="…" src="…">`, escaped (`&`, `"`, `<`, `>`).
  A picture change writes the file as `src/media/uh_<normalized-name>.<ext>` (rule: `image_name` in
  `uh/validation.py`) in the same write, deletes the replaced file, and renames the file
  when the person is renamed. Allowed uploads: jpg, jpeg, png.

### 5.1 Unlimited relations, 5 important ones on the card

The data stores any number of relations, for all note types (person, event, QA, cloze).
Each relation has an `important` flag (a star in the UI). Max 5 person and 5 event relations per
note can have it. Exactly those go into the Anki note. The name says what the curator decides;
the Anki note is the result.

Behavior:

- A new relation gets `important = true` if a slot is free, else `false`. `important = true`
  on a full note is an error. The API response and the UI say which.
- Removing an `important` relation does not promote another one automatically. The UI shows
  "The card has room: 2 more relations can be important".
- Reverse relations: each direction has its own `important` flag. The rule is: store both directions and
  star only the important ones.
- **One-way on purpose:** sometimes the target is only background ("contemporary period") and a reverse
  would say nothing about it. `one_way` marks these relations, so the data gaps do not list them. A
  reverse relation removes the mark, also on load: two branches can each be right.
- Validation report lists notes with room on the card and stored relations to fill it (a
  curation to-do list).

### 5.2 Files

`src/data/notes/<id>.json` is one note; `<id>` is the GUID in URL-safe base64 (`note_id`), like in the
address of the note in the app. `src/data/tags.json` is the tag vocabulary.

```json
{
  "type": "person",
  "name": "Test Person",
  "date_start": "1800",
  "tags": ["UH::Region::Europe"],
  "relations": [{"target": "ZTE", "description": "took part", "important": true}]
}
```

- Only filled fields are there, one per line, each tag and each field of a relation on its own line. So
  git shows and merges single fields.
- A relation is in the file of its source. Relations are sorted by target ID, tags by name: two branches
  that each add one seldom touch the same place.
- Translations ([ADR 006](../adr/006-translations.md)) are in `src/data/translations/<language>/<id>.json`, with
  the texts of the relations by target ID. Each note has a GUID for each language, also without a translation. The checks are those of the English text; the numbers of the hidden parts
  of a cloze must be the same. When somebody empties an English text, its translations go too. A name, question or cloze text is needed in one language only.
- The name is not in the file name: a rename would move the file, and git would lose parallel edits.
- An unknown field, a field that is there twice (a merge can do that), a target that does not exist and
  a sixth important relation of a type are load errors.
- New notes come from the app or `anki-edits`, because the file name is the GUID.

## 6. API (for agents and the UI)

### Agent interface: HTTP + OpenAPI

**Decision:** agents use the HTTP API directly. Agents know REST well, and the same API
works for a later public server. Agents discover it via `/openapi.json`. The skill file
(`.claude/skills/entity-manager`) gives the workflow and examples with `curl`. If the
server is not running, the agent starts `uv run main.py serve --no-ui` in the background.

Optional later: a thin CLI (`uv run uh …`) that only sends HTTP requests, if `curl` with
nested JSON turns out to be error-prone in practice. It has no logic of its own.

### HTTP endpoints

`{id}` is the note `id` (see "Identity" below).

```
GET    /api/snapshot                     all notes, relations, tags, revision (+ ETag)
GET    /api/notes?q=&type=&tag=          fuzzy search: id, guid, type, name, dates
GET    /api/notes/{id}                   all fields, outgoing + incoming relations
GET    /api/notes/{id}/candidates        related candidates by time overlap + tags
GET    /api/notes/{id}/cards?language=   its Anki cards as HTML, from src/note_models, + CSS
POST   /api/notes                        create (wraps a changeset)
PATCH  /api/notes/{id}                   update fields, needs "version"
DELETE /api/notes/{id}                   409 if incoming relations exist, ?force=true
PUT    /api/notes/{id}/relations/{target_id}   {description, important?, one_way?}, create or replace
DELETE /api/notes/{id}/relations/{target_id}
POST   /api/changesets                   {actor?, ops: [...], dry_run} → result or all errors
POST   /api/uploads                      multipart image → {upload_id}
POST   /api/notes/{id}/picture           multipart image + alt (upload + set_picture op)
DELETE /api/notes/{id}/picture
GET    /api/validate                     full validation report
GET    /api/tags                         vocabulary + usage counts
GET    /api/translations/{language}      missing and old translations
POST   /api/query                        {sql}, read-only, local mode only
GET    /api/status                       revision, files valid / errors, last sync result
POST   /api/sync                         canonicalize + write build/ + validate → report
GET    /api/events                       SSE: {"revision": n} after any write or reload
GET    /media/{file}                     from src/media/
```

### Changeset ops

A note is referenced by `{"guid": "…"}`, or by `{"ref": "new1"}` for a note created
earlier in the same changeset (`create_note` takes an optional `ref`).

| Op | Fields |
|---|---|
| `create_note` | `ref?`, `type`, `fields`, `tags`, `translations?`, `checked?` → returns the new `guid` |
| `update_note` | `note`, `version`, `fields?` (partial), `tags?` (full list), `translations?` (partial, `{"de": {"name": "…"}}`), `checked?` (`{"de": {"name": true}}`: still correct) |
| `delete_note` | `note`, `version`, `force?` (also deletes incoming relations) |
| `set_relation` | `source`, `target`, `description`, `important?`, `one_way?`, `reverse_description?`, `translations?` (`{"de": "…"}`), `checked?` |
| `delete_relation` | `source`, `target` |
| `set_picture` | `note`, `upload_id`, `alt?`, `alt_translations?` |
| `remove_picture` | `note` |

Agent-oriented properties:

- **Name lookup:** `GET /api/notes?q=Bismarck` returns GUIDs. Ambiguous input is never
  guessed.
- **Atomic changesets** with `dry_run`. All validation errors come back at once, each with
  op index, field and reason. An agent can add a person and 6 relations in one call, or
  nothing.
- **Error responses** use one shape (`{errors: [{op, field, code, message, guid?}]}`, `guid` is the note concerned, `message` names it), so agents
  can fix and retry.
- **Result** of a changeset: new GUIDs by `ref`, `important` of each relation, new versions,
  and the `inverse` ops (for undo).
- **Read-only SQL** replaces ad-hoc Cypher. Agents write good SQL. Recursive CTEs cover
  graph walks at this scale. Enforced with `sqlite3` `set_authorizer` (read and function
  actions only) and a `set_progress_handler` time limit (1 s).
- The simple CRUD endpoints are wrappers around a one-op changeset.
- **Optimistic concurrency now, not later.** Each note has `version` = hash of its own
  fields, tags and outgoing relations (by GUID, so a rename of a target does not change
  it). `update_note` and `delete_note` need it; mismatch → `409`. Relevant already in v1:
  an agent and the human in the UI can edit the same note at the same time. A content hash
  also survives a reload, unlike a counter.
- Every changeset has an `actor` (default `local`). Not stored in v1.
- **Identity is the Anki GUID.** GUIDs contain `/`, `#`, `?`, `{`, `|` and more. The ASGI
  server decodes `%2F` before routing, so a percent-encoded GUID in a path is ambiguous.
  Path params are therefore the note `id` = GUID in base64url without padding. Every
  note response has `guid` and `id`. JSON bodies use the plain GUID. In Anki the field `ID` has the
  `id`, because a card template cannot read the GUID.
- **Reverse relations:** `reverse_description` on `set_relation` also creates or replaces
  B→A in the same changeset. Both limits of important relations are checked.

## 7. UI (v1, minimal)

Principle: **load everything once, do everything client-side.** The full snapshot is
~1 MB. Search, filter and navigation have no network round-trip. Writes are optimistic
(rolled back with inline errors if the server refuses). SSE triggers a refetch when the
server revision is newer, so agent changes appear live while the human watches.

Layout: list (left) · detail/editor (center) · 1-hop neighborhood graph (right).
On a phone these are three screens, one at a time, and every action has a button: no keys, no hover.
An upright tablet (from 700 px) shows the list next to the note or the graph.
The card on the timeline can shrink to one line there, which also hides the zoom buttons (two fingers zoom).
Apart from that, all above the timeline can shrink to a thin bar there: the years on the screen, the number of notes if
a filter hides some, and the button to open it again.
Help that is not needed all the time is behind a small "?" (`Hint.tsx`): hover, click or `Enter`.
URLs: `#/note/<id>` and `#/timeline/<id>`, so browser back/forward work and both views have the same
selected note.

v1 features:

- Command palette (`Ctrl+K`): fuzzy jump to any note, and all actions.
- One filter for the list and the timeline, in a bar above both: text, note types, years or a named
  period, tags, data gaps.
  The type is a criterion like the others, not a separate list. One search field finds every criterion, so
  nobody must know the menus. An active filter is always visible, with the number of hidden notes.
- QA and cloze have no dates, so no bar on the timeline: each one is a mark at the notes it is about, and
  the time filter uses the dates of these notes. A relation is not required (a hard rule would refuse
  notes from Anki); "To do" lists cards without one.
- Detail editor: fields show as rendered HTML. Inline edit as simple text (line breaks, lists, `*italic*`,
  `**bold**`, Markdown links) or as raw HTML, with a preview. No WYSIWYG editor: browsers rewrite the
  HTML (`<div>`, `&nbsp;`), so a small edit would change unrelated parts of the text.
- Preview Anki cards (button below the note, also for visitors): question and answer sides one after the other. The
  server fills the templates of `src/note_models` for each request, by the rules of Anki.
- Relations editor: autocomplete target, edit description. A group for persons and one for events, each with
  "★ 3 of 5" (the limit is per target type), important ones first. A star or the `a` key toggles `important`.
  "Also add reverse" toggle with its own description field (prefilled if B→A exists).
  A row shows both descriptions, → and ←, and both can be edited there.
  A relation without a reverse shows it in its row: create the reverse, or keep it one-way. Incoming relations are
  listed only when they have no reverse, with the same actions.
- Picture: drop a file, choose a file, or paste (`Ctrl+V`) an image on a person or an event.
  An event picture is only on the backs of the Anki cards: on the front it could give the answer away.
  The description of the current picture (alt text) is a field like the others. The editor reminds the user to fill `source & license`.
- Neighborhood graph: click a node to navigate. The side panels are resizable and can be closed.
- Action: Sync. A notice shows the result, file errors stay below the header.
- "About" in the header (on a phone: in the menu) has all about the site: what it is, license, source code,
  feedback and privacy. There is no footer: below a scrolling list it is hard to reach, and got stuck halfway.
- The result of the last sync is the tooltip of the Sync button. On the server, the draft dialog says if the
  published edits are in the review branch.
- Errors are shown where they are caused (field, relation row, tags, picture, Sync button), never only at the
  top or bottom of the page, and scroll into view.

Keyboard (all actions reachable without mouse; `?` shows the list):

| Key | Action |
|---|---|
| `Ctrl+K` / `/` | jump / filter |
| `j` `k` | next / previous in list |
| `1`–`4` | show only a type, or all again (person, event, QA, cloze) |
| `e` / `Enter` | edit focused field |
| `Ctrl+Enter` / `Esc` | save / cancel |
| `r` | add relation |
| `g` | focus graph, arrows to move, `Enter` to open |
| `n` | new note |
| `a` | mark the focused relation as important |
| `u` | undo last change (inverse changeset) |
| `v` | switch between the timeline and the list |
| `l` / `h` | hide or show the list / the graph |
| `Ctrl+S` | sync |

Speed budget: any keystroke action < 50 ms; edit round-trip < 200 ms on localhost.

### 7.1 Timeline

Goal: a beautiful, user-friendly way to navigate the history graph, for learners too (and
for the hosted read-only visitors later). The editor stays the tool for data entry.

Ideas, to decide when we build it:

- **Time axis layout:** x = year, nodes placed by date; events as bars over their
  duration, persons as life spans. Relations as edges. This uses the strongest property
  of the data: almost every node has dates.
- **Rich nodes:** portrait, name, dates, "known for". Click to expand neighbors.
- Filter by tag (region, period, theme). Path between two nodes.

**Library choice.** No single library is best at all three needs: (a) rich, beautiful
nodes, (b) whole-graph overview, (c) time-axis layout.

| Library | Rich nodes | Large graph | Layouts / algorithms | Notes |
|---|---|---|---|---|
| React Flow | best (React components, DOM) | weak (DOM) | none built in | made for node editors |
| Cytoscape.js | limited (stylesheet, images; HTML via plugin) | good (canvas) | many, + graph algorithms | best single all-rounder |
| Sigma.js + graphology | limited | best (WebGL) | via graphology | for overviews |
| AntV G6 | good (custom + React nodes) | good (canvas/WebGL) | many | heavy; docs mostly Chinese-first |
| D3 (own code) | full control | depends | d3-force, d3-scale | most code to write |

Observations:

- The time axis is mostly a layout problem: x from the dates (`d3-scale`), y to avoid
  overlap. Every renderer can show preset positions. So (c) does not decide the library.
- The data is small: ~200 nodes today, maybe ~2,000 later. DOM rendering is fine for any
  neighborhood or filtered view. Only a full overview needs canvas/WebGL.

**Decision: our own timeline (HTML and CSS, no library).** Prototypes in React Flow, Cytoscape.js and
own code were compared with the real data. In the libraries a zoom scales time and text together, so
text becomes unreadable. In our timeline a zoom stretches only the time, items are real links
(keyboard, screen reader, new tab) and the code is 3 kB (Cytoscape.js: 139 kB). `graphology` stays the
client graph model. To do before about 2,000 notes: render only the visible rows.

**Two scales.** The linear axis is true to length: it does not shrink empty time, because that made 500 million
years look like a century. It is the default: only there you can compare lengths. The logarithmic axis shows all
time at once. True length needs much scrolling, so a strip shows all time in log scale: it
marks the years on the screen, and a click goes there, or to a note near the click: between old notes
is much empty time. A click says only *where*; the zoom buttons and the edges of the window say *how much*. A
jump that also changed the zoom was tried first, and its result was a surprise each time.

**A missing end means different things** (`lib/spans.ts`). A person born less than 120 years ago is alive: the bar and
the time filter go on to the end of this year, and the dates say "born 1956". An older person (a fossil such as Lucy)
and an event have only one date, so they are a point. A period goes on until today
([ADR 004](../adr/004-periods-are-notes.md)). The age limit avoids a field "alive", which nobody would keep up to date.

**The filters stand between the strip and the ruler.** Directly above each other, a log and a linear ruler looked
like the same thing. The strip also shows where the notes are. Count bars on the ruler were visual noise, so they
are gone, and with them the orange color for periods with few notes.

**A click selects, it never filters.** This is the same for notes and periods. The card of a period has the
button "Only this period" for the filter. "‹" and "›" on the card go to the previous and the next note in time,
over any empty time between them. They step through the notes that match the filter, so they need no options.

**First user: the curator.** A click keeps a note selected, its card opens the editor. The view shows data gaps: notes without
relations, missing reverse relations, room on the card.

The neighborhood graph used React Flow first. Its fixed top handles made all arrows start at the top,
and two columns by date read better than a circle, so it is own code too (`hoodLayout`).

## 8. Concurrency and external edits

- Writes are serial (one lock). Each changeset is all-or-nothing in memory; on disk, all
  temp files are written first, then replaced one after the other.
- Agent vs. UI conflicts on one note → `409` via `version` (§6).
- External file edits are detected and reloaded (§3). Invalid files block writes.
- A BOM, CRLF and another JSON layout are accepted on load. Writes always produce the canonical
  form. `validate --auto-fix` restores it too.

## 9. Hosted version

Decision and alternatives: [ADR 003](../adr/003-hosted-version.md). Operation:
[hosting.md](../hosting.md). `main.py serve-hosted` is the same app with these additions:

- **`auth`:** GitHub login (`/auth/login`, `/auth/callback`, `/auth/logout`), a signed session
  cookie, and `AccessMiddleware`, which decides before a body is read:

  | Who | May |
  |---|---|
  | visitor | all reads except `/api/validate`, `/api/events`, `/api/feedback`, `/api/draft` and `/api/uploads/*`; `POST /api/feedback` |
  | other GitHub user, if there is a privacy notice | edits in the own draft, "Send for review" |
  | editor (`UH_EDITORS`) | all reads, publishes the own draft, decides about drafts of others |
  | nobody | `/api/query`, `/api/sync` (local app only) |

  A new write route is for editors only by default. It also sets the security headers.
- **`drafts`:** a write of a signed-in person never goes to the store. It changes the draft of this person
  (`/api/draft`, in the SQLite file of `feedback`). The rules are in the domain module `draft`:
  - A draft is a list of changes: note, field (or relation, picture, whole note), old and new value. The old
    value is what was published at the first edit of this field.
  - Each reader with a draft gets the published notes with these changes on top. The revision is the revision
    of the store plus the number of edits of the draft, so both kinds of change reach the page.
  - "Publish" makes one changeset from the draft and gives it to the store: same checks, one commit.
  - It is a conflict if the published value is neither the old nor the new value. The person keeps or discards
    the own value. Other fields of the same note are no conflict.
  - "Send for review" locks the draft until its author takes it back or an editor decides. The editor accepts or
    rejects each change (`/api/reviews`). The accepted ones are one commit with the contributor as author and
    the line `Reviewed-by`. The contributor sees the result and the comment in the draft dialog.
  - A bar below the header tells a contributor that changes wait and only they can see them, with "Review and send".
    A contributor did not find the "Draft" button. Editors have no bar.
  - A decision names the version that the editor saw. If the draft or the notes changed, it is refused.
  - Limits for people who are not editors: 1 MB for a draft, 500 MB for all uploads together.
  - New pictures stay in the uploads folder of the clone until then. Unused ones go after 7 days, at a start.
- **`publish`:** the store calls it after each write; it commits, pushes and merges `main`. A git
  error never fails an edit: the files are written, the next cycle tries again.
- **`GET /api/session`:** `{hosted, can_edit, can_publish, can_login, user, privacy}`. The UI shows visitors a read view
  without edit controls and data gaps, and starts on the time axis. `allows()` filters keys, help and
  palette.
- **`feedback`:** messages of visitors in one SQLite file, until an editor closes them. A message is about the
  site, a note or one part of a note. The contact is optional; the browser keeps it for the next message. No IP
  address or account is stored. It is off without an operator for the privacy notice, and in the local app.
- **`digest`:** a thread that mails the new feedback together when no more comes. The database knows what is not
  mailed yet, so a restart loses nothing.
- **`mail`:** tells the editors by SMTP about new feedback and drafts for review, in a thread of its own. An error is
  only logged: the list in the app is what counts.

## 10. Phases

0. **Guardrails.** Lint, format, types, tests, coverage, one `check` command, CI, commit
   hook.
1. **Core + API.** Domain model, CSV codec with round-trip test (incl.
   the relations that are not on cards), validation, changesets, store with write-through, SQL index,
   HTTP API, Sync, new skill. Remove Neo4j.
   → Agent flow works. Neo4j gone.
2. **UI v1.** Snapshot, list, editor, relations (important / other, reverse), picture
   upload/paste, actions, palette, keys, SSE, status bar.
3. **UI v1.1.** Neighborhood graph, undo.
4. **Timeline** (§7.1).

Each phase is usable alone. Phase 1 removes the main friction.
Step-by-step tasks: `.claude/run/PLAN.md` while the run lasts, then `jj log`.

## 11. Testing

Test behavior through public entry points; tests must not break on an internal rename.

- **Integration (the bulk):** through `Store.write` / the HTTP API (`TestClient`) on real
  files in a temp dir. Minimal fixture datasets from factories (`make_person(**overrides)`,
  fake names). Results checked through the read endpoints or by reading the files.
  Covers: changesets (atomicity, dry-run, refs, 409, rename propagation, undo via
  `inverse`), every validation rule, write-through, reload on external change, invalid
  files block writes, pictures, `important` limit and split, Host/Origin checks, read-only SQL.
- **Unit (rare):** parsers only — dates, references, codec details.
- **Golden:** load + write of the real `src/data/` is byte-identical.
- **Sync:** on a temp copy; files canonical and valid afterwards, each note with the
  fields of its note type.
- **Invariant tests that enumerate:** every non-GET route refuses a foreign `Origin`;
  every changeset op has an `inverse` test.
- **Architecture test:** the layer table of §4, as import rules with a reason in each
  failure message; each rule is shown to fail on a violating sample.
- **E2E (few):** Playwright, one or two workflows, semantic locators (role, label, text),
  navigation by clicks, never URLs with ids.
- No skips: every test runs locally and in CI.
