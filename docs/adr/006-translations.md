# ADR 006: One File per Note and Language, One Deck per Language

* **Status:** Accepted
* **Date:** 2026-12
* **Builds on:** [ADR 005](005-json-files-drafts-and-feedback.md) (one JSON file per note)

## Context

The app, the deck and the website must be available in more than one language, first German and Spanish.
English stays the source language, but a text can start in any language.

## Decision

### Storage

- **Each language has its own file for each note:** `src/data/translations/<language>/<id>.json`, with the file
  name of the English note. There can be many languages, and nearly nobody works with more than one of them.
  So the English files stay short, and a person finds one language in one folder.

  ```json
  {
    "guid": "...",
    "name": "...",
    "known_for": "...",
    "relations": { "<id of the target>": "..." },
    "checked": { "known_for": "1f0c2a9b" }
  }
  ```

- **The app writes a note and its translations together.** A translation of a relation that is gone is ignored
  and goes with the next write. A translation file without its note is an error.
- **Translated:** name, known for, summary, question, answer, text, picture description, notes, and the
  descriptions of relations. **Shared:** dates, tags, pictures, "Source & License", relations.
- **Tags, field names, note types, card templates and the texts on the cards** are translated in
  `src/languages/<language>.yaml`. The data has the English tags only.
- **Dates stay English in the data** and get their format on output, also the years in a relation.
- **A missing translation shows the English text.** Without an English text, all decks show the text in another
  language. No note is left out, so relations need no special case.
- **A person writes a new note or relation in the own language,** because having to write English can stop them.
  The translation into English is a later step. `main.py translations`, `main.py sync` and the menu "To do" of
  the app name the texts without English.

### Decks

- **One deck per language, with its own GUIDs, note type IDs and deck IDs.** So two decks can be in one
  collection. A user cannot change the language of a deck and keep the learning progress.
- **Each note has a GUID for each language from the start,** also without a translation. The app makes it when
  it makes the note. It is stored and never changes, like all GUIDs ([deck-updates.md](../deck-updates.md)).
- The English deck keeps its GUIDs, IDs and folder. The other decks are in `build/Ultimate_History_<LANGUAGE>`.

### Corrections

- **A person can correct one language only.** The app saves the change in that language and asks for nothing
  else. The maintainers decide if the other languages need the same change.

### Old translations

- **If the English text comes after the translation,** nothing is old: it was made from it.
- **The git history tells which translation is old:** the English text is not the one that the translation was
  made for, which is the English text in the commit that last changed the translation. If somebody undoes the
  change of the English text, the translation is current again.
- **`checked` marks a translation that is still correct** after a change of the English text, for example a
  corrected typo. It has a short hash of the English text that a person compared. The next change of the
  English text ends the mark by itself.
- **The CI job only reports.** Missing and old translations never fail a check.
- **Machine translations are permitted as a draft.** Nothing marks them; people correct them like all other text.

## Alternatives Considered

- **Translations in the file of the English note:** the English text and all translations are in one place, but
  each new language makes each file longer, and people have to find their language in it.
- **A hash of the English text for every translated text:** needs no git history, but adds some thousand lines
  that say nothing in the normal case, and each one can be wrong after an edit by hand.
- **A line in the commit message** to mark a correct translation: lost when commits are squashed, and the app
  cannot set it for one field.
- **GUIDs computed from the English GUID:** no storage, but a change of the rule would change all of them.
- **Leave out notes without a translation:** relations to them would need a rule too.
- **Store the source language of each note:** one more field to keep right. Which texts are there tells enough.

## Consequences

- Until somebody translates them, the English deck can have single texts in another language. So look at the
  report before a release.
- A change of an English text and its translation is in two files, and the text of a relation is not next to its
  description in English. The app shows both together in the section "Translations" of a note.
- The report needs the full git history. A shallow clone reports less.
- A release has the pictures once per deck. `build/` is not in git ([ADR 005](005-json-files-drafts-and-feedback.md)).
- A new language needs one file in `src/languages/`, the GUIDs of all notes, the texts of the app and the
  pages of the website.
