# Deck Updates

How a release reaches people who already have the deck, what breaks an update, and the one-time
upgrade from 0.4.0 to 0.5.0.

## What a normal import does

A normal import is a double-click on the `.apkg` with the default options. It updates an old note
only if the note type has the same fields and card templates as before: same names, number and order
([Anki FAQ](https://docs.ankiweb.net/faqs/some-updates-were-ignored-because-the-note-type-has-changed.md)).

| Change in the release | Result of a normal import |
|---|---|
| Content of a note, new notes | Updated if the note in the file is newer: the whole note, personal fields too |
| HTML or CSS of a card template | Updated |
| A field or card template is added, removed, renamed or moved | All old notes of this type are ignored |
| A note gets another type | This note is ignored |
| A note gets another GUID | A second note, without the learning progress |
| A note is deleted | It stays in the collections of the users |

## Rules

- **After 0.5.0, the fields and the list of card templates are frozen.** Collect such changes for a
  major release, and write upgrade steps for it.
- **Never change a GUID.** Wrong GUIDs in one release of Ultimate Geography still caused a problem
  [4.5 years later](https://github.com/anki-geo/ultimate-geography/issues/718).
- **Export every release from the same profile** (`anki_release_dir`). It has the IDs of the published
  note types; with other IDs Anki sees other note types.
- **Name deleted notes in the release notes.** Users must delete them by hand.

## Upgrade from 0.4.0 to 0.5.0

0.5.0 adds fields to all four old note types, so a normal import is not enough. The last new field,
`ID`, has the ID of the note in the app. No card shows it yet: a later release can add a link such as
`https://app.ultimatehistory.org/#/note/{{ID}}`, which is only a template change.

Text for the release notes and AnkiWeb:

> **Update from 0.4.0, one time only**
>
> 1. Sync all your devices. Then use Anki 23.10 or later on a computer.
> 2. File > Import: select the new file.
> 3. Turn on "Merge note types" and set "Update notes" to "Always". Import.
> 4. Sync, and select "Upload to AnkiWeb".
> 5. Tools > Empty Cards: delete the empty cards.
>
> You keep your learning progress. The import overwrites your own changes, also in the personal
> fields. To keep the personal fields, update with CrowdAnki and mark them there as personal. Click OK
> in the five "Change Note Type" windows and change nothing in them.
>
> Did you already do a normal import? Do these steps now; they repair the deck.

"Always" is necessary: the merge gives the old notes a new date, so "If newer" then skips them.

### Test results

Tested on 2026-12-24 with the `anki` library (25.09.2 and 26.11), the 0.4.0 file from GitHub with a
schedule on all cards, and a test build with the 0.5.0 fields. No way lost learning progress.

| What the user does | Old notes updated (211) | New notes (189) | The release after 0.5.0 |
|---|---|---|---|
| Normal import | 0 | 189 | The 211 stay old |
| The upgrade steps | 211 | 189 | Normal import updates all |
| Normal import, later the upgrade steps | 211 | 189 | Normal import updates all |
| "Merge note types" without "Always" | 0 | 189 | Normal import updates all |
| CrowdAnki | 211 | 189 | CrowdAnki updates all, without questions |

- Seven cards "Name to Related Event" become empty: the only event of the person is now a period.
- People who change from the `.apkg` to CrowdAnki get a second deck, `Ultimate History_2`, with all
  their cards. The first deck is then empty.
- Not tested: the file from AnkiWeb, and an import on a phone.

### To do before the release

1. **Period gets the same fields as Event, in the same order.** Pax Romana, Victorian Era, Age of
   Enlightenment and Classical period (music) change from Event to Period and keep their GUIDs. With
   different fields, the merge adds the event fields to Period, and the next normal import ignores all
   28 periods.
2. **A command that tests the exported `.apkg`** (see below).
3. **The upgrade steps** in the release notes, [ankiweb-description.md](ankiweb-description.md) and
   [installation.md](installation.md).

## Test a release file

1. Import the last published file into a new collection, and give all cards a schedule. Do this for the
   file from GitHub and for the file from AnkiWeb.
2. Import the new file with the options from the release notes.
3. Compare: each note is equal to the source, no schedule changed, and only the expected cards are empty.
4. Change all notes, export again and do a normal import: all notes must update.

The notes need real dates. If their dates are in the future, "Merge note types" alone seems to work.

## Rejected: keep the fields of 0.4.0

Periods, event pictures and the link could go into old fields such as `Notes`. A normal import then
updates all old notes (tested). But each new kind of data needs such a workaround, and four old event
notes stay as duplicates.
