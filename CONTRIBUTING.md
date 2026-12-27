# Contributing to Ultimate History

Contributions are welcome! You can help by adding new historical figures and events, or improving existing cards.

Note that this guide refers exclusively to modifying the content of the cards, for example fix an incorrect birth date, rewrite the summary of a historical event or add a new historical person. For larger or structural changes see the [development guide](docs/development.md).

## Three Ways to Contribute

### Option 1: Edit in the Web App

This is the easiest way, also for a new person or event. You need a GitHub account, but no knowledge of Git.

1. **Sign in** at [app.ultimatehistory.org](https://app.ultimatehistory.org) and edit the notes
2. Click **Review and send** (or "Draft"). Before that, only you can see your changes
3. Write why, and click **Send for review**

[Step by step, with pictures](https://ultimatehistory.org/docs/contribute/)

### Option 2: Edit the Files on GitHub

Each note is one JSON file in [`src/data/notes/`](src/data/notes). To correct a note:

1. **Search** this repository for the name of the note and open its file
2. **Edit** the text with the pencil button. Do not change `type`, `target` or the file name
3. **Submit a pull request**: GitHub creates the fork for you

For a new person or event, use the web app (above), Anki (below), or open an [issue](https://github.com/omarkohl/ultimate-history/issues).

### Option 3: Edit in Anki

1. **Install [CrowdAnki](https://ankiweb.net/shared/info/1788670778)** plugin in Anki
2. **Download** `Ultimate_History_CrowdAnki.zip` from the [latest release](https://github.com/omarkohl/ultimate-history/releases/latest), extract it, and **import** the folder with CrowdAnki. For German, Portuguese and Spanish, take the file with `_DE`, `_PT` or `_ES`
3. **Make your edits** in Anki
4. **Export** the deck with CrowdAnki
5. **Open an [issue](https://github.com/omarkohl/ultimate-history/issues)** and attach the exported `deck.json` as a ZIP file. The maintainers take your edits out of it

The export also contains the text in your personal fields, and an issue is public. To send only your edits, compare the export with the release, delete everything from the diff that is private, and attach the diff:

```bash
git diff --no-index release/deck.json export/deck.json > edits.diff
```

## Guidelines

- Ensure facts are accurate and sourced
- Keep descriptions concise but informative
- Use these date formats: `1815`, `June 1815`, `18 June 1815`, `44 BCE`. Put `c. ` before an estimate: `c. 1760`, `c. June 1815`, `c. 18 June 1815`. If sources give two dates, use the better supported one and put the other one in the notes.
- Link related people, events and periods
- Do not use copyrighted content

## Dates

Give the most exact date that a reliable source supports, and never more. Use `c. ` for an estimate (`c. 1480`).

### Which calendar?

Use the date that English-language references give. This is the custom of historians: they usually keep the
calendar of the time and place and do not convert.

- **Before 15 October 1582:** normally the Julian calendar. Do not convert: the Ninety-five Theses are from
  31 October 1517, not 10 November.
- **After that:** it depends on the country. Spain, Portugal and Poland changed to the Gregorian calendar in 1582, Britain
  in 1752, Russia in 1918.
- **If references give both dates:** use the Gregorian one ("New Style") and write the Julian one ("Old Style") in
  `notes`. Example: Ivan the Terrible.
- **If references give only the Julian date after 1582:** use it and say so in `notes`. Example: Elizabeth I.
- **Year:** it starts on 1 January, also where people of the time counted from another day (in England 25 March).

So a date is not always an exact distance to today, and two dates from different countries can be some days
apart although they look equal. We accept this, because the cards must agree with books and Wikipedia.

## Tagging System

Tags allow users to filter the deck for specific topics they want to study. All tags follow the format `UH::<Category>::<Value>` with three categories: **Region**, **Period**, and **Theme**.

### Principles

1. **Every card needs at least one Region and one Period tag** - This ensures users can filter by geography and time
2. **Theme tags are optional** but helpful for cross-cutting topics
3. **Use the most specific applicable tag** - A card about Beethoven should use `UH::Region::Europe::Western`, not just `UH::Region::Europe`
4. **Multiple tags are fine** - Events spanning regions/periods should have multiple tags

### Region Tags (Hierarchical)

Regions use a 2-level hierarchy (`UH::Region::<Continent>::<Part>`, for example `Europe::Western`). Always use the most specific level that applies. `UH::Region::Global` has no sub-regions. All allowed tags are listed in [`src/data/tags.json`](src/data/tags.json).

**Examples:**
- French Revolution → `UH::Region::Europe::Western`
- Mongol Empire → `UH::Region::Asia::Central` + `UH::Region::Asia::East` + `UH::Region::Europe::Eastern`
- World War II → `UH::Region::Global`
- Meiji Restoration → `UH::Region::Asia::East`

### Period Tags (Centuries)

Use century tags for all content. For ancient history, use "BCE" suffix.

Periods are centuries (`UH::Period::19th_Century`, `UH::Period::5th_Century_BCE`), plus `UH::Period::Prehistory` and `UH::Period::4th_Millennium_BCE`.

**Guidelines:**
- Events: every century in which the event took place
- Persons: every century in which the person lived **at the age of 20 or more**. This stands for the active period, and everybody gets the same result
- Before 3000 BCE: `4th_Millennium_BCE` or `Prehistory` (before 4000 BCE)
- 1900 is the last year of the 19th century

**Examples:**
- Napoleon (1769-1821) → `UH::Period::18th_Century` + `UH::Period::19th_Century`
- Franz Schubert (1797-1828) → `UH::Period::19th_Century` (a child in the 18th century)
- WWI (1914-1918) → `UH::Period::20th_Century`
- Roman Republic (509-27 BCE) → Multiple century tags as appropriate for specific content

### Theme Tags (Curated List)

Themes categorize content by subject matter. Use only the approved themes, listed with their descriptions in [`src/data/tags.json`](src/data/tags.json).

**Guidelines:**
- Most cards should have 1-2 themes; avoid over-tagging
- If a theme doesn't fit, don't force it - Region and Period are sufficient
- New themes require discussion via GitHub issue before being added

### Tag Examples

| Content | Tags |
|---------|------|
| Napoleon Bonaparte | `UH::Region::Europe::Western`, `UH::Period::18th_Century`, `UH::Period::19th_Century`, `UH::Theme::War`, `UH::Theme::Politics` |
| Industrial Revolution | `UH::Region::Europe::Western`, `UH::Period::18th_Century`, `UH::Period::19th_Century`, `UH::Theme::Economy`, `UH::Theme::Science` |
| Confucius | `UH::Region::Asia::East`, `UH::Period::6th_Century_BCE`, `UH::Period::5th_Century_BCE`, `UH::Theme::Religion` |
| Silk Road | `UH::Region::Asia::Central`, `UH::Region::Asia::East`, `UH::Region::Europe`, `UH::Theme::Economy` |

## Need Help?

- New to GitHub? [First contributions guide](https://github.com/firstcontributions/first-contributions)
- Questions? Open an [issue](https://github.com/omarkohl/ultimate-history/issues)
