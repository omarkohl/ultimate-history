# Development Guide

This guide covers the technical details for developing and maintaining the Ultimate History project.

## Architecture

The app writes the deck in the CrowdAnki format (`uh/crowdanki.py`) and finds the edits that somebody made in
Anki (`uh/anki_edits.py`). Why: [ADR 005](adr/005-json-files-drafts-and-feedback.md).

- `build/` - CrowdAnki files, one folder for each language (generated, not in Git)
- `src/data/` - the notes, one JSON file each, and the tags (format: [design 5.2](design/webapp.md#52-files))
- `src/note_models/` - Note types and card templates
- `src/languages/` - what the decks in other languages call the tags, fields, cards and texts on the cards

## Common Development Tasks

```bash
# Most common workflow: canonicalize the data files, write the deck to build/, validate
uv run main.py sync

# List the edits made in Anki, from a CrowdAnki export, then write some of them
uv run main.py anki-edits <deck.json>
uv run main.py anki-edits <deck.json> --apply 1,3

# Verify and fix data
uv run main.py validate
uv run main.py validate --auto-fix
```

### Translations

[ADR 006](adr/006-translations.md) has the rules. `uv run main.py translations` counts the missing and old
translations and names the old ones (`--list`: also the missing ones). It reads the git history, so commit first.
The CI job `translations` shows the same and never fails. A note that somebody adds by hand gets its GUIDs with
`uv run main.py validate --auto-fix`.

### Edits made in Anki

Somebody sends a CrowdAnki export (`deck.json`) or a diff between the release and the export. An export in use changes
thousands of lines without any edit. Take the edits out of it:

```bash
uv run main.py anki-edits deck.json
uv run main.py anki-edits deck.json --apply all
```

For a diff, make the export first: extract the `_CrowdAnki.zip` file of that release and run
`patch Ultimate_History/deck.json edits.diff`.

The command compares the export with the release that its deck description names. It takes this release from the tag
`v<version>` up to 0.5.0, and later from the GitHub release (kept in `.cache/`). For another base, for example a deck
of your own with a `-dev` version, use `--base <deck.json>`. It ignores the personal fields, the tags `leech` and `marked`, the order and
the study options. Pictures, deleted notes, unknown names and fields that changed in the app too are only
listed: a person decides. An export of a deck in another language (`Ultimate_History_DE`) works the same way:
its texts become translations, its dates and tags change the shared ones. New notes and relations need no
English text; somebody can translate them later.

## Local web app and API

```bash
uv run main.py serve             # 127.0.0.1:8765, API + UI (builds web/dist when needed)
uv run main.py serve --no-ui     # API only (no Node needed)
uv run main.py serve --port 8766 # or UH_PORT=8766, one server per checkout
```

The API schema is at `/openapi.json` (every changeset op has an example); `/docs` shows it.
`POST /api/sync` writes the deck like `main.py sync`;
the answer lists the validation errors.
Every change is validated and written to the data files at once (design section 3). Review
with `jj diff`. The server only accepts requests with a local `Host`, and write requests with
no `Origin` or its own. Bodies over 1 MB (uploads over 10 MB) are refused.

`uv run main.py serve-hosted` is the public server with login and git commits: [hosting.md](hosting.md).

## Web app (`web/`)

React + TypeScript + Vite (npm, Node >= 22.12). `serve` runs `npm ci` if `web/node_modules`
is missing and `npm run build` if `web/dist` is missing or older than the sources.
For development run `uv run main.py serve --no-ui` and `npm run dev` in `web/`; the Vite
dev server proxies `/api` and `/media` to port 8765.

`web/openapi.json` and `web/src/lib/api-types.ts` are generated and committed. After an API
change run `uv run main.py gen-api` (CI fails on a diff). Only `src/lib/api.ts` imports
the generated types.

State lives in `src/lib/store.ts` (zustand, no React): the snapshot with indexes by id, guid
and type; `apply(changeset)` shows the predicted result at once (`optimistic.ts`), rolls back
and returns the errors on refusal; the SSE revision triggers a refetch when it is newer.
Fetch errors set `error` (shown with a retry button in `App.tsx`).

Logic stays in `src/lib` (tested): `keymap.ts` (the key table of design section 7, `?` help;
`resolveKey` ignores plain keys while typing), `list.ts` (filter, `j`/`k` step), `route.ts`
(`#/note/<id>`), `search.ts` (fuse.js for the `Ctrl+K` palette), `editor.ts` (editable fields per type,
changeset builders, error grouping). Components are thin.

Editing (`Field.tsx`, `FieldEditor.tsx`): a field shows its HTML as Anki does (`Html.tsx`: known tags only,
no attributes, web links only). A click on it, `e` or `Enter` opens it; `Ctrl+Enter` (`Enter` in a one-line
field) or a click outside saves and closes, `Esc` cancels. Long fields open as text: line breaks, `*italic*`, `**bold**`,
Markdown links (`lib/markup.ts`). A switch shows the raw HTML. HTML that would change on the way back opens
only as raw HTML. The text of a cloze note has buttons to hide a part (`lib/cloze.ts`, shortcuts as in Anki); its
format is checked before saving and again by the server. Several fields can be open; `saveField` in `edit-actions.ts` keeps own saves from
causing version conflicts. Values are trimmed. Tags save at once; `n` opens the new-note form.

Errors (`Errors.tsx`) stand directly below the control that caused them and scroll into view: in the field, the
relation row, the tags, the picture, the dialog, or below the Sync button. A refused new note moves the focus to the
first wrong field. Only undo has no place of its own; it uses the notice.

Relations (`Relations.tsx`, `lib/relations.ts`): one group each for persons, events and periods, each with its
number; important relations come first. A row has the description of each direction, with the round arrow of the
graph (`Way.tsx`): → from the open note, ← back to it. A star (or `a` on a focused row) toggles `important`, the
descriptions edit in place, `r` focuses the add form (target with autocomplete, description, "Also add
reverse"). A relation without a reverse offers "Create reverse" (asks for the description) or "Keep one-way" (no
reverse needed, `one_way`); the latter is then shown as a chip. "One-way from other notes" lists the incoming relations
without a reverse, with the same choices; an incoming relation with a reverse is not listed. The error of a relation save is in its row. Saves of tags and
relations run one after another (`edit-actions.ts`); a toggle reads the state the previous save made.

Pictures (`Picture.tsx`, `lib/picture.ts`): persons, events and periods. Drop a file on the picture box, choose one
(button) or paste with `Ctrl+V` (a pure image paste outside inputs and dialogs). One upload runs at a
time. "Picture description" (`picture_alt`, plain text for screen readers) belongs to the current picture:
`update_note` accepts it only while there is a picture, and a new picture starts without one.
A reminder shows while a picture has no `source & license`.

Neighborhood graph (`Graph.tsx`, `lib/graph.ts`, own SVG and HTML): the open note in the middle, its
persons left, events and cards right, both by date. A star means important (on the card of the open note).
An arrow in a circle on a neighbor is a one-way relation and shows its direction; the lines only connect.
Point at a neighbor to read both descriptions, click to open it. Keys: `g`, arrows, `Enter`. The middle stays in view while long columns scroll.
A "?" button explains it.
Drag the borders of the list and the graph to resize them (keys on the focused border: left, right,
`Home`, `End`; `Enter` or a double-click resets). `l` and `h`, or « and » in the corner, close and open them
(`PanelToggle.tsx`). `lib/panels.ts` keeps the widths and what is closed in the browser.

Filter (`FilterBar.tsx`, `lib/filter.ts`): one bar and one filter (`lib/view.ts`) for the list and the
timeline. Criteria: text, types, years, tags, data gap ("To do", editors only). Values of one kind are
alternatives, each kind must match. The search field also suggests types, years (`1789-1815`,
`lib/years.ts`), named periods and tags (`lib/suggest.ts`). While a filter hides notes, a line says how many, with one chip
for each value. QA and cloze have no dates: they take the time of their related notes.

Named periods ("Bronze Age", "Edo period", `lib/periods.ts`) are choices in the Time menu. They are
notes (type `period`, [ADR 004](adr/004-periods-are-notes.md)) that need a region tag and a source for the dates.

They are also bars on the timeline, if they are not too short to see and not many screens long; a click
filters and selects the period, so its card has the "Edit" button. The periods related to the active note have a thick border. The ruler "Log" (`RulerSwitch.tsx`, `buildLogAxis`) shows all time since the formation of the Earth: each power of ten of
years ago has the same width. Notes that are too near to each other become a dot with a number
(`clusterItems`); hover shows the names, a click zooms in. Each scale keeps its own place.

Phone (`PHONE` in `hooks.ts`, at most 900 px wide): one screen at a time, the list, the note or its graph
(`data-screen` in `App.tsx`). An open note has "‹ List", "Note", "Graph" and "Timeline" in the header (`Header.tsx`);
Undo, Sync and the account are in the menu ☰. "Filters" opens the types and menus, and each menu is a sheet from the
bottom (`Menu.tsx`). The card of the timeline stands below the axis. The closed panels and widths of the desktop have no
effect. ▴ next to the strip with all time shrinks all above the timeline to a thin bar with the years on the
screen (`HeadToggle.tsx`, `smallHead` in `lib/panels.ts`). Without a mouse (`TOUCH`, `.touch-only`), an edit has "Save" and "Cancel", a first tap in the graph shows the
relation and the next one opens the note, and two fingers zoom the timeline. A note opens at its top; the way back in
the history keeps the place (`useScrollPlace`).

Selection: the URL holds the selected note in both views (`#/note/<id>`, `#/timeline/<id>`,
`lib/route.ts`), so a change of the view keeps it, also when there is none. The palette keeps the view.

Timeline (`v` or "Timeline"): the persons and events on a time axis. QA and cloze have no bar: `?2` on a
bar counts those about this note that match the filter, and the card lists them. `Timeline.tsx`
applies the filter and shows the relations of the active note and its card;
`TimeAxis.tsx` draws the axis. `lib/view.ts` keeps the
position while the list is open. `lib/axis.ts` maps years to places. The linear axis is true to length. A browser
cannot scroll billions of pixels, so a near view covers only the time around one year (`MAX_PX`, `around`); near its
end, or after a jump, the axis is built again around the new year. `Overview.tsx`, the strip with all time,
stands above the filters with the zoom buttons (`TimeAxis.tsx` puts them there with a portal). A click or a drag of its
blue window moves the view and never changes the zoom; a drag of an edge of the window does (not by touch). A click near
a note goes to the note. Gray bars show how many of the matching notes start there (`density`). Blue is for persons, orange for events, violet for
periods; the accent color frames the years on the screen. `lib/timeline.ts` packs the rows. Only CSS
(`--k`) computes the item positions, so a zoom step does not render the items again. Keys there:
arrows, `Home`, `End`, `+`, `-`, `0` (the selected period, else the notes after 4000 BCE; on the log scale all time), `l` (linear or log ruler), `Enter` (editor); `Ctrl`+wheel zooms, drag pans.
A click on the time bar centers that year; it never filters (the Time menu and the search field do). A click keeps a note selected while you scroll (`Esc`,
`✕` or a click on an empty place ends it); its card has the "Edit" button, and "Jump to it" scrolls the axis back to the note. A double-click or `Enter` opens it at
once. Without a click, the note below the pointer is active; its card keeps the place for the buttons, so that a click moves nothing. The active note has lines to its relations; an arrow in a circle marks a one-way relation, as in the
neighborhood graph.

Undo (`u`): the store keeps a stack of the `inverse` changesets of successful changes (edits,
relations, pictures; not dry runs or undo itself). `u` waits for pending saves, then sends the
newest one; undos run one after another. Only the `update_note` and `delete_note` inverses carry a
`version`; relation and picture inverses do not, so undo can overwrite a later edit of the same
relation or picture. A refused inverse (conflict, validation) is dropped and its errors show for
5 s in a status line below the main view; after a network or HTTP failure it stays on the stack.

Sync (`Ctrl+S`, the header button or the palette) runs through
`lib/status.ts` (`POST /api/sync`). `AnkiActions.tsx` has the button
and shows the errors of a run below them until closed. Its tooltip is the result of the last sync.
`StatusProblems.tsx` shows the file errors of `/api/status` (20 at most); it refreshes with every revision.

In `web/`: `npm run check` (prettier, eslint `strictTypeChecked` with zero warnings, tsc,
dependency-cruiser, vitest with 90 % coverage on `src/lib/**`), `npm run fix`. Dependency
rules are in `web/.dependency-cruiser.cjs`; `web/test/depcruise.test.ts` proves each one
fails on a sample. ESLint disables need a reason: `// eslint-disable-next-line rule -- why`.

## Project site (`site/`)

The static page at <https://ultimatehistory.org>, built with [Astro](https://astro.build). It links to the deck on
AnkiWeb and to the app. The numbers, the chart and the sentences come from `build/Ultimate_History/deck.json` at
build time, so run `uv run main.py sync` first; if a link of the story is no longer in the deck, the build fails. The credits of the pictures come from
"Source & License".

The site is in English (`/`), German (`/de/`), Portuguese (`/pt/`) and Spanish (`/es/`), the home page and the guide. The texts of the home
page are in `site/src/home/<language>.ts`, the guide is in `site/src/content/docs/<language>/docs/`. Change a page in
all languages in the same commit. The names of menus and buttons of Anki come from
[its own translations](https://github.com/ankitects/anki-core-i18n). Each language has its own deck on
AnkiWeb; the addresses are in `site/src/links.ts`, the guide and `web/src/About.tsx`.

```bash
npm ci --prefix site
npm run --prefix site dev      # http://localhost:4321
uv run main.py site            # all checks: format, types, tests, build, browser tests
```

Take the pictures of the app again after a visible change (also the timeline in the README):
`npm run --prefix site screenshots -- http://127.0.0.1:8765` (address of a [read-only copy](hosting.md#try-it)).
Add `de`, `es` or `pt` after the address for the pictures of that language. This also works for `cards` and `contribute`.
The timeline with the relations is a lossless WebP in `docs/imgs/` (other languages: `docs/imgs/<language>/`), for the
AnkiWeb pages and, in English, the README.

`npm run --prefix site previews` makes the pictures that show when somebody shares a link to the site or the app
(`site/public/preview*.png`). The app takes its picture from the site, so publish the site before the app.

The pictures of "Suggest a change" need a signed-in contributor. Start `serve-hosted` with a new `UH_CLONE_DIR`,
`UH_PRIVACY_NAME`, `UH_PRIVACY_CONTACT` and the `SESSION_SECRET` of `tools/e2e.py` as `UH_SESSION_SECRET`, then:

```bash
export UH_SESSION=$(uv run python -c 'from tools.e2e import cookie_of; print(cookie_of("history-fan", 2))')
npm run --prefix site contribute -- http://127.0.0.1:8765
```

**User guide** (`/docs/`): how to install, update, study and contribute. The pages are in `site/src/content/docs/docs/`, the
navigation is in `site/astro.config.mjs` ([Starlight](https://starlight.astro.build) makes the search and the theme).
The search works in a build only, not in `dev`: `npm run --prefix site build`, then `npx --prefix site astro preview
--root site`. Links between the pages are tested. Update the guide in the same commit as the behavior it describes.

After a change of the card templates, take the pictures of the cards again:
`npm run --prefix site cards -- http://127.0.0.1:8765` (address of the local app). This also makes the cards in
`docs/imgs/` for the home page, the README and AnkiWeb. The pictures show
the cards as an Android phone does: 412 px wide, with Roboto. The pictures of Anki itself
(`site/src/assets/docs/anki/`) are made by hand, one for the light and one for the dark theme.

**Publish:** a push to `main` publishes the site if it changes `site/`, `src/media/` or `docs/imgs/`. A change
of the notes alone does not, so publish by hand after a release of the deck. The site always shows the notes on `main`,
which can be newer than the deck on AnkiWeb. By hand:
`gh workflow run site.yml`. Set up, one time only:

1. GitHub, "Settings", "Pages": Source "GitHub Actions", Custom domain `ultimatehistory.org`.
2. DNS: replace the `A` and `AAAA` records of `ultimatehistory.org` with those of
   [GitHub Pages](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site/managing-a-custom-domain-for-your-github-pages-site#configuring-an-apex-domain),
   and add `www` as a `CNAME` to `omarkohl.github.io`.
3. When GitHub has the certificate, turn on "Enforce HTTPS".

## End-to-end tests

`uv run main.py test-e2e` builds the UI, copies the repo to a temp dir, starts `serve` and a
read-only `serve-hosted` there and runs Playwright (`web/e2e/`, Chromium) against it, so nothing touches `src/data/`. Extra
arguments go to Playwright (`-g name`). Without arguments it runs three groups of tests at the same time, each with
its own copy and servers, and then `speed.spec.ts` alone. Install the browser once with
`npx --prefix web playwright install chromium`. The tests need Docker: the hosted app sends its e-mails to
[Mailpit](https://mailpit.axllent.org/), with STARTTLS and a login, and `mailAbout` in `web/e2e/helpers.ts` reads them. Tests seed their notes through the API, navigate
with clicks and keys (palette, never URLs with ids) and find elements by role, label or text.
`speed.spec.ts` checks the budget of design section 7 (key action < 50 ms, save < 200 ms, medians).

## Checks

```bash
uv run main.py check         # all checks, stops after a group that fails
uv run main.py fix           # format + lint fix
uv run main.py format-check  # or: format, lint, typecheck, test, validate, web, site, test-e2e
uv run main.py commit-messages  # or with a git range: HEAD~3..HEAD
```

`check` runs the checks in groups (`CHECK_GROUPS` in `main.py`), those of a group at the same time.
Only a failed check shows its output. `test-e2e` measures speed: other heavy programs can make it fail.
`test` uses all processor cores (`pytest -n auto`). `web` runs `npm ci` only if `package-lock.json` changed.

`make` lists the same commands as short targets (`make check`, `make test ARGS="-k name"`).

CI runs each target as its own job. A Claude Code hook
(`.claude/hooks/check-before-commit.sh`) runs `check` before `git commit`, `jj commit` and
`jj squash`. For a `jj commit` or `jj squash` that changes only `src/data/` and `src/media/` it runs only
`validate`; for one that changes only `docs/` and `*.md` files, only the test of the links. If the version of the
deck (`src/headers/description.html`) changes too, it runs `check-release`: `validate`, the links and `anki-edits`.
A `jj squash` of another revision (`-r`, `--from`) always runs `check`.
The hook runs before the command, so edit and commit in separate commands: it stops a `jj commit`
or `jj squash` without changes.

Run one test (E2E: see above):

```bash
uv run pytest tests/test_x.py
uv run pytest tests/test_x.py::test_name
uv run pytest -k name
```

Suppressions are per line, with a reason in the same comment (no `# ruff: noqa`, `# mypy:`):
`# noqa: E501  # reason`, `# type: ignore[code]  # reason`.

Commit messages (`tools/commit_messages.py`, also a CI job): `<type>(<scope>): <text>` with at
most 72 characters, the scope is optional; then an empty line and a body with at most 80
characters per line. One long word (a URL) may be longer. Types: build, chore, ci, data, docs,
feat, fix, perf, refactor, revert, style, test. Merges and Dependabot commits are not checked.
`check` looks at the commits that are not on `origin/main`; correct one with `jj describe <id>`.

## Releasing the Deck

Read [deck-updates.md](deck-updates.md) first: it says which changes break the update for users.

1. Bump the version:
   ```bash
   uv run main.py bump-version
   ```

2. Update [CHANGELOG.md](../CHANGELOG.md) with the release notes and update [ankiweb-description.md](ankiweb-description.md) with the new version and a summary of changes, then commit

3. Run `uv run main.py release-files`. It writes the deck and one CrowdAnki ZIP file for each language to `build/`.
   If it warns about texts without English, translate them first: `uv run main.py translations` lists them

4. Tag the release:
   ```bash
   jj tag set v0.99.0 -r @-
   ```

5. Start Anki with the release account:
   ```bash
   anki -b anki_release_dir
   ```

6. Import the latest version via CrowdAnki plugin: `build/Ultimate_History`, then the folders of the other languages.
   Do steps 7 to 12 for each deck

7. Run maintenance tasks in Anki:
   - Tools → Check Media
   - Tools → Empty Cards

8. Sync with AnkiWeb

9. Export the deck as `.apkg` file, with media and without scheduling information

10. Test the file with the last published files ([deck-updates.md](deck-updates.md)):
    ```bash
    uv run main.py check-apkg <new .apkg> <old .apkg>...
    ```

    For the other languages add `--language de --beside <new English .apkg>`.

11. Publish a new release on GitHub and upload the `.apkg` files and the `build/*_CrowdAnki.zip`
    files. Rename the `.apkg` files to `Ultimate_History.apkg`, `Ultimate_History_DE.apkg`,
    `Ultimate_History_ES.apkg` and `Ultimate_History_PT.apkg`. Do not rename the ZIP files: `anki-edits` looks for them. Copy the relevant changelog parts from
    [CHANGELOG.md](../CHANGELOG.md).

12. Go to https://ankiweb.net/decks and share the deck. Paste the whole content of [ankiweb-description.md](ankiweb-description.md) as the description (update it first with the latest version and changes); [German](ankiweb-description.de.md), [Portuguese](ankiweb-description.pt.md), [Spanish](ankiweb-description.es.md).

13. Publish the site: `gh workflow run site.yml`.

14. Bump the version to the next `-dev` by repeating steps 1-2.

## Releasing the App

The app has its own version and the tag `app/v<version>`. Deck releases have the tag `v<version>` and publish no
image. The version of the app is only in the tag and in [CHANGELOG-APP.md](../CHANGELOG-APP.md).

Each change that users or hosts of the app notice adds a line to "Unreleased", in the same commit: what is different
for them, not how it is made. If a host must do something (settings, data), write it below "Update from <last version>".
Use full URLs, because relative links do not work in a GitHub release. No check finds a missing line.

1. Compare "Unreleased" with the commits since the last release: `jj log -r 'app/v0.3.1..main'`
2. Rename "Unreleased" to `0.4.0 - <date>`. Commit: `chore: release app 0.4.0`.
   `uv run main.py app-notes app/v0.4.0` shows the text of the release
3. Add a new, empty "Unreleased" above it. Commit: `chore: start the next app changelog`
4. Push `main` and wait until CI passes
5. Tag the commit of step 2, not `main`, and push the tag:
   ```bash
   jj tag set app/v0.4.0 -r <commit>
   git push origin app/v0.4.0
   ```

If all CI jobs pass, `.github/workflows/check.yml` publishes the [Docker image](hosting.md#images) (job
`publish-image`) and makes a GitHub release with the text of the changelog (job `release-app`). A tag without a
section in the changelog publishes nothing. "Latest" on GitHub stays the deck release. The
server gets the new image with the update command in [hosting.md](hosting.md#operation). After a
change of the data format on `main`, release the app soon: an old app keeps its old data.

GitHub makes a new package private. After the first run, one time only: open the package `ultimate-history` on
GitHub, "Package settings", "Change visibility", "Public".

Test the image on your computer, with the limits of `deploy/compose.yaml`:

```bash
uv run main.py test-image   # builds ultimate-history:test; needs Docker; not a part of check
```

To run your own image with Compose, set `UH_IMAGE=ultimate-history:test`.

## Exploring the data

Use the read-only SQL endpoint of the running app (design sections 5 and 6), for example to list
notes by number of relations:

```bash
curl -s localhost:8765/api/query -H 'Content-Type: application/json' \
  -d '{"sql": "SELECT source_guid, COUNT(*) n FROM relation GROUP BY source_guid ORDER BY n DESC LIMIT 10"}'
```

Tables (SQLite, built from the data files; see `SCHEMA` in `uh/index.py`):

- `note`: guid, type (person, event, qa, cloze), name, known_for, summary, date_start,
  date_end, year_start, year_end, picture, picture_alt, question, answer, text, notes,
  source_license, version
- `relation`: source_guid, target_guid, description, important, one_way
- `note_tag`: guid, tag
- `tag`: name, description

## Claude Code Integration

Claude Code creates and edits entities with the `entity-manager` skill. The skill uses the
HTTP API of the local app (`uv run main.py serve --no-ui`, started by the agent if needed)
and `curl`: search, read, one atomic changeset per person with its relations, dry run first.
**It is imperative that you validate such content, for example by cross-checking with
Wikipedia!**

Invoke it by asking Claude to add entities ("Add Napoleon Bonaparte", "Link Bismarck to the
Franco-Prussian War") or with `/entity-manager`.

Every change is written to the data files at once. Review with `jj diff`, then run
`uv run main.py sync` and commit.
