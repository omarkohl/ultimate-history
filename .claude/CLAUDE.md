# Ultimate History Project

Anki deck for learning human history, collaboratively edited.

## Index

- Design: [docs/design/webapp.md](../docs/design/webapp.md)
- Autonomous multi-step runs: read [AUTONOMOUS-RUNS.md](AUTONOMOUS-RUNS.md) first; plan in `.claude/run/PLAN.md`
- Decisions: [docs/adr/](../docs/adr/)
- Content that is planned but not started: [docs/deck-todo.md](../docs/deck-todo.md)
- Before a change of fields or card templates: [docs/deck-updates.md](../docs/deck-updates.md)
- Checks, running one test, workflow: [docs/development.md](../docs/development.md)

These rules override consistency with surrounding (legacy) code.

## Historical Accuracy

**Accuracy is absolutely fundamental.** When adding or editing any historical data:
- Never invent or hallucinate facts, dates, relationships, or details
- If in doubt, search Wikipedia or ask the user to research
- Wikipedia is enough for uncontested facts (names, dates, offices). Contested facts (death tolls,
  figures of campaigns, who was responsible) need a named scholarly source and go in as a range,
  above all for the history of the CCP and the PRC
- Prefer leaving a field empty over guessing

## Project Structure

- `main.py` - Task runner for common commands
- `src/data/` - Raw data used to generate Anki decks (edit these)
- `src/note_models/` - Note type and card type templates (HTML, CSS)
- `build/` - Generated Anki decks for CrowdAnki plugin, not in Git (DO NOT edit manually or read it)

## Common Commands

Use `uv run main.py <command>`:
- `sync` - Write the deck to `build/` and validate the data
- `release-files` - `sync`, then one CrowdAnki ZIP file per language for the GitHub release
- `anki-edits <deck.json>` - List the edits of a CrowdAnki export; `--apply 1,3` writes them

## Development Workflow

- Use `uv` for running Python code
- Use `jj` for version control
- Edit files in `src/`, never modify or read `build/` directly
- `build/` contains CrowdAnki format decks, only modified by running `uv run main.py sync`

## Personal Fields

- **Personal fields are always empty**: Columns like `personal related person 1-3`, `personal related event 1-3`, and `personal notes` exist for Anki users to add their own notes locally. They are never used in this project and should be left empty in exports.

## Security

- **NEVER read the `.env` file** - It contains sensitive credentials (Neo4j passwords, API keys). Use environment variables that are already loaded.

## Checks

- `uv run main.py check` must pass before every commit.
- Exceptions, without code tests, lint and e2e:
  - only data (`src/data/`, `src/media/`): `uv run main.py validate`
  - only docs (`docs/`, `*.md`): `uv run main.py test --no-cov -n 0 tests/test_repo_hygiene.py -k markdown_links`
  - only docs and the deck version (`src/headers/description.html`): `uv run main.py check-release`
- Never weaken a check to pass it: no new suppression, skip, xfail, lowered threshold,
  removed rule or deleted test without the user's approval. Suppressions are per line,
  with a reason in the same comment.

## Tests (TDD, mandatory)

1. Write the test. Run it and **read the failure output**: it must fail for the expected reason.
2. Write the minimum code. Run the test green.
3. Refactor without changing the test.

Exceptions: pure styling, refactors already covered by tests.

- Test behavior through public entry points (store, HTTP API).
- Use real files in a temp dir and factories with minimal valid notes.
- Unit tests only for parsers.
- A test that breaks on an internal rename with no visible change is a bad test.
- No assertions on calls of internal helpers. No shared state between tests.

## Comments

- At most one per ~50 new lines, two lines each. These are limits, not targets. Zero is normal.
- Delete test: cover the comment. If the code says the same, delete it.
- Forbidden: comments that narrate code, docstrings that repeat types.

## Commits and docs

- Conventional commits: subject at most 72 characters, body lines at most 80. After a commit
  run `uv run main.py commit-messages`.
- Self-review the diff (`jj diff`) before you report done.
- Never push without explicit permission, each time.
- Docs, ADRs and the skill change in the same commit as the behavior they describe.
- A change that users notice adds a line to "Unreleased" in the same commit: `CHANGELOG.md` for the deck,
  `CHANGELOG-APP.md` for the app. Say what is different for the reader, not how it is made.

## Python Code Standards

- **Always** run Python scripts with `uv run <script>` (never with plain `python`)
- **Always** format and lint code with `uv run ruff check --fix` and `uv run ruff format` before committing
- **Always** write CSV files with these exact settings:
  ```python
  csv.DictWriter(
      f,
      fieldnames=fieldnames,
      lineterminator="\n",
      quoting=csv.QUOTE_ALL,
      escapechar=None,
      doublequote=True,
  )
  ```
