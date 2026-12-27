# ADR 005: One JSON File per Note, Drafts and Feedback

* **Status:** Accepted, built in steps (see the end)
* **Date:** 2026-12
* **Changes:** [ADR 002](002-local-webapp-csv-write-through.md) (CSV files, brain-brew) and
  [ADR 003](003-hosted-version.md) (no database, one commit per edit)

## Context

The app will be public at `app.ultimatehistory.org`. The maintainer is the only contributor for now, but
other people must be able to help without much work for either side.

- Nobody ever sent a CSV contribution, and git merges the CSV files badly (see the table).
- Edits made in Anki are a selling point of CrowdAnki and must stay possible.
- In the hosted app each save is one commit, so edits that belong together cannot stay together.
- Only editors can change something. Other people cannot suggest an edit or report an error.

## Decision

### Storage and export

- **The source is one JSON file per note in git,** with the relations that start at this note. A relation
  has the ID of its target, not its name and dates.
- **The app writes `deck.json` itself.** The CSV files, `recipes/` and brain-brew go. `build/` is
  not in git: each GitHub release has one CrowdAnki ZIP file for each language. (Until 0.5.0 it was in git. That made
  each clone bigger with each language, and the files were older than the data between two releases.)
- **All note types get the field `ID`,** so that a card can link to its note in the app. A card template
  can read the fields, but not the GUID. The export fills the field.
- **Edits made in Anki come as a CrowdAnki export or as a diff** between the release and the export, in an issue. A
  command compares this with the release it comes from and lists the real edits
  as a changeset. A person selects the edits, and the app applies them.

### Contributions in the app

- **Git stays the only source for the notes.** One SQLite file on the server has what is not published:
  feedback and drafts.
- **A draft is a list of changes on top of the published notes.** The public and other contributors do not
  see it. "Publish" makes one commit with a message. The server compares each field with its value at the
  start of the edit, so only two edits of the same field are a conflict.
- **Everybody can send feedback, every GitHub user can send a draft for review, only editors publish.** An
  editor sees the old and the new text and accepts or rejects each field. The contributor is the author
  of the commit.
- **Feedback and drafts for review are one list in the app,** for editors only. The app shows the number
  of open items. (Later: it can also tell the editors by
  [e-mail](../hosting.md#e-mail-to-the-editors).)
- **Only a short list of HTML tags is allowed in the fields,** before other people can send edits. Anki
  runs scripts in cards.

## Alternatives Considered

Two edits at the same time to the same note, to neighbors in the file or to linked notes, merged by git
(120 trials):

| | CSV | `deck.json` | One JSON file per note |
|---|---|---|---|
| Merged correctly | 0 | 84 | 98 |
| Merged without a conflict, but wrong | 19 | 23 | 0 |
| Lines that change for one corrected date (median) | 6 | 6 | 1 |

- **`deck.json` as the source:** it has no place for relations that are not on cards, one-way marks and tag
  descriptions. An export from a collection in use also changes the order and the study options.
- **SQLite as the source:** git cannot show or merge it. The notes would need a copy in git and a sync in
  both directions. Speed is no reason: the app reads 400 JSON files in 8 ms.
- **Live edits and a "Commit" button instead of drafts:** simpler, but unfinished work is public, and the
  edits of two people mix.
- **Feedback as GitHub issues:** needs an account and a second place to look.
- **AnkiCollab** (updates and suggestions in Anki): an add-on for all users and a second source.

## Consequences

- The fields of the note types change with 0.5.0. We avoid later changes, because each one needs special
  steps from all users ([deck-updates.md](../deck-updates.md)).
- CrowdAnki users cannot update with `git pull`. They download the ZIP file of the release, or build the deck.
- The comparison of an export needs the files of its release on GitHub, so a release must keep them.
- Contributors who edit files edit JSON. A table in Excel is no longer possible.
- The database needs a backup. Without it, only feedback and drafts are lost, never a published note.
- Anonymous feedback needs a limit for the number and the size of messages, and a privacy notice.

## Steps

1. Own export of `deck.json` with the field `ID`. Then release 0.5.0.
2. JSON files and the command for edits made in Anki. Remove the CSV files, `recipes/` and brain-brew.
3. The list of HTML tags. Host the app with feedback and with the link on the cards.
4. Drafts, then "Send for review".
