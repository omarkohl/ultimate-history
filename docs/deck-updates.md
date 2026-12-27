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

- **Avoid changes of the fields and of the list of card templates.** They are possible, but then every
  user must follow special steps, as for 0.5.0. Collect such changes in one release.
- **Never change a GUID.** Wrong GUIDs in one release of Ultimate Geography still caused a problem
  [4.5 years later](https://github.com/anki-geo/ultimate-geography/issues/718).
- **Export every release from the same profile** (`anki_release_dir`). It has the IDs of the published
  note types; with other IDs Anki sees other note types.
- **Event and Period keep the same fields, in the same order.** A note can change between them. With
  different fields, "Merge note types" adds the fields of one type to the other, and the next normal
  import ignores all notes of that type.
- **Name deleted notes in the release notes.** Users must delete them by hand.

## Decks in other languages

The German, the Portuguese and the Spanish deck have their own GUIDs (in the translation files), note type IDs and
deck IDs (in `src/languages/`), so a user can have more than one deck ([ADR 006](adr/006-translations.md)). The rules above hold for
each deck. For a new language:

- **All IDs in `src/languages/<language>.yaml` and all GUIDs are final with the first release.**
- **A new name of a field, a card or a note type in `src/languages/` is a change of the fields** for the users of
  that deck. So check these names before the first release. New texts on the cards and new tags are no problem.

## Upgrade from 0.4.0 to 0.5.0

0.5.0 adds fields to all four old note types, so a normal import is not enough. The last new field,
`ID`, has the ID of the note in the app. Each answer has a link with it to
`https://app.ultimatehistory.org/?lang=en#/note/{{ID}}`, where people can report a mistake.

Users follow the steps in the [user guide](https://ultimatehistory.org/docs/update-to-0-5/)
(`site/src/content/docs/docs/update-to-0-5.mdx`).
[ankiweb-description.md](ankiweb-description.md) has a copy; remove it when few people still have 0.4.0.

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
- The steps also work for 0.2.1 and 0.3.0. After an update from 0.1.0 or 0.2.0 the contents and the
  progress are right too, but `check-apkg` fails: those files had other note type IDs, so the note types
  are now called "Event+".
- Not tested: the file from AnkiWeb, and an import on a phone.

## Test a release file

```bash
gh release download v0.4.0 --dir /tmp/uh
uv run main.py check-apkg <new .apkg> /tmp/uh/Ultimate.History.apkg <file from AnkiWeb>
```

The command compares the new file with the source, so run it on the released commit. It uses temporary
collections, never your own Anki.
A deck in another language needs `--language`, and no old file for its first release. `--beside` tests a user who has
two decks:

```bash
uv run main.py check-apkg --language de --beside <English .apkg> <German .apkg> <old German .apkg>...
```

 For a new user and for a user of each old file it checks that:

- each note is equal to the source, no picture is missing, and no card loses its learning progress,
- the upgrade steps update all notes, and a normal import of the next release does so too.

It also says if a normal import is enough. If not, the release notes need the upgrade steps. It lists the
empty cards and the deleted notes. It does not test an update with CrowdAnki or on a phone.

## Rejected: keep the fields of 0.4.0

Periods, event pictures and the link could go into old fields such as `Notes`. A normal import then
updates all old notes (tested). But each new kind of data needs such a workaround, and four old event
notes stay as duplicates.
