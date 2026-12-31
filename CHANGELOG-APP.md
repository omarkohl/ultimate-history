# Changelog of the App

What is different for the people who use or host the [app](https://app.ultimatehistory.org). The deck has
[its own changelog](https://github.com/omarkohl/ultimate-history/blob/main/CHANGELOG.md).

## Unreleased

### Changed
- On a phone, the arrows that open the collapsed bars of the timeline are larger and easier to see
- On a phone, the collapsed bar of the selected note shows the name first; the dates get the space that is left

## 0.6.0 - 2026-12-31

### New
- On a phone, the button ▴ above the timeline hides all above it, except a thin bar with the years on the
  screen. The browser remembers it

### Changed
- "About" leads to the deck on AnkiWeb in the language of the app

### Fixed
- The way back to a note keeps your place, also when its picture loads slowly
- Timeline: the blue window on the strip with all time no longer gets narrower when you scroll past the present
- Living persons: the bar on the timeline goes on until today, before it was only a point in the year of birth. A
  filter for years finds them in every year since then, and their dates say "born 1956"
- Timeline: a selected period stays on the screen when you press "Only this period"

## 0.5.0 - 2026-12-27

### New
- The app and the notes are also in European Portuguese

### Changed
- The menu of the language shows its name and opens the list with one click, as on the website

### Update from 0.4.0
- If you host the app, update soon. 0.4.0 does not know Portuguese and refuses all new data from `main`: it continues to
  show the old notes, without the 16th century. After the update, the app gets the new notes by itself

## 0.4.0 - 2026-12-27

### New
- The app and the notes are also in German and Spanish. The language is that of the browser, and everybody can change it
- Editors correct one language without a change of the others, and write new notes and relations in their own
  language. The section "Translations" of a note compares two languages; "To do" shows what is not translated
- Visitors can send feedback about one field, and leave a contact
- Editors can filter, select and delete many messages at the same time
- The app can send an e-mail to the editors about feedback and drafts for review
- "About" shows the version of the app

### Changed
- A visitor can send one message every 10 seconds, not 5 per hour. The app keeps 2,000 open messages at most
- The bar with all of time is above the filters
- Contributors see that their changes are not sent yet, also on a phone

### Fixed
- The card on the timeline does not move when a click keeps a note

### Update from 0.3.1
- Update soon: the notes now have translations, and 0.3.1 does not show changes made after that
- For e-mails, set `UH_SMTP_HOST`, `UH_MAIL_FROM` and `UH_MAIL_TO`
  ([settings](https://github.com/omarkohl/ultimate-history/blob/main/docs/hosting.md#e-mail-to-the-editors)). Without
  them, the app sends none

## 0.3.1 - 2026-12-25

- This and older versions are only in the [list of releases](https://github.com/omarkohl/ultimate-history/releases)
