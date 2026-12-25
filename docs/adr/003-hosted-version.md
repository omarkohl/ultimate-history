# ADR 003: Hosted Version with Git as Source of Truth

* **Status:** Accepted, will change with [ADR 005](005-json-files-drafts-and-feedback.md)
* **Date:** 2026-12
* **Builds on:** [ADR 002](002-local-webapp-csv-write-through.md)
* **Operation:** [Hosting the Site](../hosting.md)

## Context

The visualization is useful to everybody, also without Anki. Trusted people must be able to edit
without a local setup. Accuracy is fundamental, so edits need a review. Excel and Anki
contributions through git must keep working.

## Decision

- **Git stays canonical.** The server has a clone. One changeset (since ADR 005: one published draft) is one commit, with the editor as
  author, on a review branch (`web-edits`). It is pushed in the background, never with force and
  never to `main`. `main` is merged in every 5 minutes. A merge that conflicts or makes the data
  invalid is undone.
- **Published edits are live before the review**, because the site serves the clone. Editors are trusted; the
  review protects the deck.
- **Login with GitHub, permission by a list of logins.** No passwords, user table or roles. The login
  is in a signed cookie; the list is checked for every request.
- **Same code as the local app.** One middleware decides access: reads are public, writes need an
  editor. SQL queries and Sync with Anki are off, and so is the live update stream for visitors.
- **Docker image and Compose file** with Caddy for TLS. No database and no other service.

## Alternatives Considered

- **Database as source of truth:** needs a two-way sync with the CSV files, the hard part of ADR 001.
- **One pull request per edit:** clean review, but many small PRs that conflict with each other, and
  the editor does not see the result.
- **Static export for visitors:** cheap and fast, but a second product beside the editor. A CDN in
  front of the server gives the same later.
- **Own accounts or e-mail login:** personal data and mail to operate. Editors without a GitHub
  account are the price.

## Consequences

- Contributions are attributed in the git history with the GitHub no-reply address.
- One server process only; the lock and the clone are not shared.
- Conflicts between `main` and the review branch are repaired by a human with git.
- No rate limit and no abuse protection beyond the list, except for feedback (ADR 005). Needed before `UH_EDITORS=*`.
