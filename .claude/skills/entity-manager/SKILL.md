---
name: entity-manager
description: Create and edit historical entities (persons, events, QA cards, cloze cards) through the local HTTP API of the app. Use when the user wants to add a new person, event, QA, or cloze, create relationships between entities, or explore existing entities to find related content.
allowed-tools: Bash, Read, Grep, Glob
---

# Entity Manager Skill

Manage historical entities (persons, events, QA, cloze) through the HTTP API of the local app (design: `docs/design/webapp.md` section 6). Every change is validated and written to the JSON files in `src/data/` at once.

**Accuracy is fundamental.** Never invent facts, dates or relations. If in doubt, check Wikipedia or ask the user. Leave a field empty rather than guess. Cross-check everything you write.

Wikipedia is enough for uncontested facts (names, dates, offices). Contested facts (death tolls, figures of campaigns, who was responsible) need a named scholarly source and go in `notes` as a range ("Estimates range from X to Y"), above all for the history of the CCP and the PRC.

**NEVER read the `.env` file.** Do not read or edit the files in `src/data/` directly: read through the API, write through changesets.

## Start the server

Each checkout runs its own server on its own port. A server of another checkout may answer on the default port and you would write to the wrong repository: choose a port that no other checkout uses (set `UH_PORT` per checkout) and check that the server you started is yours (`ps` shows its working directory).

```bash
UH_PORT=${UH_PORT:-8765}; API=http://127.0.0.1:$UH_PORT
curl -s $API/api/status || (nohup uv run main.py serve --no-ui --port $UH_PORT >/dev/null 2>&1 &)
sleep 3; curl -s $API/api/status   # {"files_valid": true, "errors": [], ...}
```

If the port is taken by another checkout, pick another port. If `files_valid` is false, fix the listed errors first (writes are refused until then). The schema of every request, with an example for each op, is at `$API/openapi.json`. Send JSON with `-H 'Content-Type: application/json'`.

## Reading

```bash
curl -s "$API/api/notes?q=bismarck"      # id, guid, type, title, dates. Filters: type=person|event|qa|cloze, tag=UH::Region::Europe
curl -s "$API/api/notes/<id>"            # all fields, version, outgoing + incoming relations
curl -s "$API/api/notes/<id>/candidates" # related candidates by time overlap and shared tags
curl -s "$API/api/tags"                  # valid tags with usage counts
curl -s "$API/api/validate"              # all problems + notes with room for important relations + wrong period tags
```

`<id>` is the `id` of a search result (path parameter). JSON bodies use the `guid`. Ambiguous names are never guessed: pick the right result yourself.

Read-only SQL for anything else. Tables: `note` (`guid`, `type`, `name`, `year_start`, `year_end`, ...), `relation` (`source_guid`, `target_guid`, `description`, `important`, `one_way`), `note_tag` (`guid`, `tag`), `tag`.

```bash
curl -s $API/api/query -H 'Content-Type: application/json' -d '{"sql":
 "SELECT name, year_start FROM note WHERE type = '"'"'person'"'"' AND year_start BETWEEN 1789 AND 1815 ORDER BY year_start"}'
curl -s $API/api/query -H 'Content-Type: application/json' -d '{"sql":
 "SELECT n.name, SUM(r.important) AS important, COUNT(*) AS total FROM note n JOIN relation r ON r.source_guid = n.guid GROUP BY n.guid HAVING total > important"}'
```

The second query lists notes with relations that are not important (curation).

## Writing: changesets

All writes are changesets: `POST $API/api/changesets` with `{"dry_run": bool, "ops": [...]}`. They are atomic: all ops apply or none, and all errors come back at once. **Always run with `"dry_run": true` first**, read the result, then send the same body with `false`.

Ops: `create_note`, `update_note`, `delete_note`, `set_relation`, `delete_relation`, `set_picture`, `remove_picture`. A note is referenced by `{"guid": "..."}`, or by `{"ref": "new1"}` for a note created earlier in the same changeset.

### Create a person with relations (one changeset)

Write the JSON to a file outside the repo (the scratchpad or `$TMPDIR`): this avoids shell quoting problems.

```bash
cat > "$TMPDIR/cs.json" <<'JSON'
{"dry_run": true, "ops": [
 {"op": "create_note", "ref": "new1", "type": "person",
  "fields": {"name": "Otto von Bismarck",
             "known_for": "Prussian statesman who unified Germany through diplomacy and war",
             "date_start": "1815", "date_end": "1898"},
  "tags": ["UH::Region::Europe::Central", "UH::Period::19th_Century", "UH::Theme::Politics"]},
 {"op": "set_relation", "source": {"ref": "new1"}, "target": {"guid": "<guid of Franco-Prussian War>"},
  "description": "orchestrated the war through the Ems Dispatch to complete German unification",
  "reverse_description": "war that Bismarck engineered to unite the German states under Prussia"}
]}
JSON
curl -s $API/api/changesets -H 'Content-Type: application/json' -d @"$TMPDIR/cs.json"   # dry run
sed -i 's/"dry_run": true/"dry_run": false/' "$TMPDIR/cs.json"
curl -s $API/api/changesets -H 'Content-Type: application/json' -d @"$TMPDIR/cs.json"   # real
```

The result has `created` (new GUIDs by `ref`), `relations` (with the `important` of each), `versions` and `inverse` (ops that undo the changeset).

Fields: person `name`, `known_for`, `date_start`, `date_end`, `notes`, `source_license`. Event `name`, `summary`, `date_start`, `date_end`, `notes`, `source_license`. QA `question`, `answer`, `notes`, `source_license`. Cloze `text`, `notes`, `source_license`. `tags` is the full list. `update_note` and `delete_note` need the `version` (missing: `version_required`). `update_note` takes the `version` from the note you read, partial `fields`, and `tags` that replaces the whole list.

### Translations (German `de`, Spanish `es`, European Portuguese `pt`)

English is the source. Send the translations in the same op as the English text: `"translations": {"de": {"known_for": "..."}, "es": {...}, "pt": {...}}` on `create_note` and `update_note`, `"translations": {"de": "...", "es": "...", "pt": "..."}` on `set_relation`. Dates, tags and `source_license` have none.

- A note or relation can have a text in another language only, because a person wrote it there. `uv run main.py translations` lists the texts without English.
- **When you change an English text, update its translations too.** If they are still correct (a typo), send `"checked": {"de": {"known_for": true}}` (`"checked": {"de": true}` on `set_relation`).
- Use the established name of a person, event or period in the language (check its Wikipedia), never a literal translation. Without an established name, keep the original one.
- Keep the HTML, the links and the cloze numbers of the English text.
- `GET $API/api/translations/de` lists what is missing and old.

### Errors

Every error has the shape `{"errors": [{"op": 0, "field": "tags", "code": "...", "message": "..."}]}`; `op` is the index in `ops`; `guid` (only when present) is the note the error is about, while `message` names it as `Name (dates)`. Fix all of them and dry run again.

- `422`: validation error (missing Region/Period tag, duplicate name, bad date, bad cloze, 6th `important` relation, ...). Nothing was written. `ambiguous_name`: an undated name with `:`, `–` or a number in parentheses; add the date. `ambiguous_description`: the target has no date and the description has `(1815):`; rephrase it.
- `409 version_conflict`: the note changed since you read it (the human may edit in the UI). Read the note again, re-apply your change to the new state, retry. Never copy the new version in blindly.
- `422 has_reverse`: `one_way` on a relation that has a reverse.
- `409 has_incoming_relations`: other notes link to the note you delete. Delete those relations first, or use `"force": true` only if the user wants the notes unlinked.
- `409 files_invalid`: the data files have errors (see `/api/status`). Writes are refused.
- `404`: unknown `<id>` in a URL path. An unknown GUID inside a changeset is a 422 `unknown_note`.

### One bad and one good request

Bad:

```json
{"op": "create_note", "type": "person", "fields": {"name": "Karl Marx", "known_for": "...", "date_start": "1818", "date_end": "1883"}, "tags": []}
```

Reason: no Region and Period tag (every card needs both, except a period).

Good:

```json
{"op": "create_note", "type": "person", "fields": {"name": "Karl Marx", "known_for": "...", "date_start": "1818", "date_end": "1883"}, "tags": ["UH::Region::Europe::Central", "UH::Period::19th_Century"]}
```

Reason: tags from the vocabulary and real dates, so the dry run passes.

### Curation with `important`

Important relations (max 5 persons + 5 events + 5 periods per note) are shown on the Anki card; all others are only stored. A new relation gets `"important": true` if the source has a free slot, else false. Set `important` on `set_relation` to choose; `true` on a full note is an error. Deleting an `important` relation does not promote another one: check `GET /api/validate` for notes with free slots and promote with `set_relation` (same description, `"important": true`).

## Review

The server writes the data files. Show the user the result with `jj diff`. Do not commit: the user decides. To undo, send the `inverse` ops of the changeset result.

## Tagging System

**Every card needs at least one Region and one Period tag.** Exception: a period needs only a Region tag. Theme tags are optional.

### Region Tags (Hierarchical, 2 levels)

Format: `UH::Region::<Continent>` or `UH::Region::<Continent>::<SubRegion>`

| Continent | Sub-regions |
|-----------|-------------|
| Europe | Western, Eastern, Northern, Southern, Central |
| Asia | East, Southeast, South, Central, West (Middle East) |
| Africa | North, West, East, Central, Southern |
| Americas | North, Central, South, Caribbean |
| Oceania | Australia, Pacific |
| Global | *(no sub-regions - for worldwide events)* |

**Always use the most specific level that applies:**
- French Revolution → `UH::Region::Europe::Western`
- Mongol Empire → Multiple tags: `UH::Region::Asia::Central`, `UH::Region::Asia::East`, `UH::Region::Europe::Eastern`
- World War II → `UH::Region::Global`

### Period Tags (Centuries)

Format: `UH::Period::<Century>`

Examples:
- `UH::Period::19th_Century`
- `UH::Period::5th_Century_BCE`
- `UH::Period::Prehistory`

**Guidelines:**
- Events: every century in which the event took place
- Persons: every century in which the person lived at the age of 20 or more (Kepler, 1571–1630: 16th and 17th; Schubert, 1797–1828: only 19th). If a person died younger, the century of death
- `UH::Period::Prehistory` before 4000 BCE; 1900 is in the 19th century
- `GET /api/validate` lists the notes whose tags do not follow the rule (`period_tags`)

### Theme Tags (Curated List)

Format: `UH::Theme::<Theme>`

| Theme | Use For |
|-------|---------|
| War | Battles, conflicts, military history |
| Politics | Governance, diplomacy, revolutions |
| Economy | Trade, industry, economic systems |
| Society | Social movements, daily life |
| Culture | Art, literature, music, architecture |
| Science | Technology, medicine, discoveries |
| Religion | Faiths, religious movements |

**Only tags in the vocabulary are valid** (`GET /api/tags`). Do not invent tags: new tags need a GitHub issue first.

## Entity Types

### Date Format

Dates support, from exact to estimated:
- Exact: `18 June 1815`; month only: `June 1815`
- Year: `1815`, `500`
- Estimated: prefix "c. " on any of these. `c. 1760`; `c. June 1815` (the month is an estimate); `c. 18 June 1815` (the day is an estimate)
- BCE: `500 BCE`, `15 March 44 BCE`, `c. 1,700,000 BCE`
- Empty for unknown

Give the most exact date that a reliable source supports, and never more. If sources only estimate, use `c. `. **One date or another** (`9 or 10 October 1813`): put the better supported date in the field and the other one in `notes` ("Some sources give 9 October 1813."). If neither is better, use the part on which they agree (`October 1813`), or `c. `. There is no "or" format: a card must have one answer. Use the calendar date that English-language references give; if they give an Old Style and a New Style date, use New Style and write the other one in `notes`. If they give only the Old Style date, use it and say so in `notes`. Reasons: `CONTRIBUTING.md`, "Which calendar?". Relations show only the years, so an exact date does not change other notes.

**IMPORTANT: If start and end years are the same, ONLY specify the start year (birth/start), not the end year (death/end).** `1914`/`1914` is wrong; give `date_start` `1914` only. Two exact dates in one year are correct: `26 August 1914`/`30 August 1914`.

### Person
- `name`: Full name
- `known_for`: Brief description of significance (used in isolation for quiz questions - must be distinctive and informative without being verbose)
- `date_start`/`date_end`: birth/death, see Date Format above. The app shows a person born less than 120 years ago without `date_end` as alive
- `tags`: Required (at least Region + Period)
- `notes`: Additional context (see Notes Field below) - **avoid duplicating information from `known_for` or relationships**
- `source_license`: Attribution

### Event
- `name`: Event name. **No year in the name** (an Anki card asks for the date). If the name is ambiguous, use the standard distinguishing name (e.g. "Second Defenestration of Prague"), not a year.
- `summary`: Brief description (used in isolation for quiz questions - must be distinctive and informative without being verbose)
- `date_start`/`date_end`: see Date Format above
- `tags`, `notes`, `source_license`: Same as Person
- `notes`: **Avoid duplicating information from `summary` or relationships**

### Period (named span of time, `type`: `period`)
- An event happened (actors, causes, results). A period is a name that historians give to a span of time ("Edo period"). In doubt, make an event
- `name`: with the region if the dates hold only there ("Bronze Age (Near East)")
- `summary`: what makes the period different, without its dates or name (used in isolation for quiz questions)
- `date_start` required; an empty `date_end` means "until today"
- `source_license`: required, for the dates and the summary
- `notes`: conventions and other dates that historians use
- Relations: the most important persons and events, and the periods before, after or around it. Each kind gives a card that asks for **one** of them, so the description says why it matters ("came after it: ...")
- From a person or event to a period: only if the description says more than the dates ("emperor whose death ended it"). From one period to another: both directions

### Notes Field

The `notes` field is valuable for adding historical context that doesn't fit elsewhere.

**IMPORTANT: Avoid duplication.** Don't repeat information already in:
- `known_for` or `summary` fields
- Relationship descriptions
- Other notes

Use notes to include:
- Interesting historical details and trivia not mentioned elsewhere
- Context that helps understand the person/event's significance
- Explanations of unusual names, terms, or dating systems
- Key dates and specific facts worth remembering
- **Pronunciation guides** for names not intuitive to English speakers

#### East Asian names

For Chinese, Taiwanese and other East Asian notes, `notes` starts with the name in Chinese characters and its romanizations, then the rest: `毛澤東 (Pinyin: Máo Zédōng; Wade–Giles: Mao Tse-tung). He ...`. The characters are traditional for now; a choice between traditional and simplified is planned ([deck-todo.md](../../../docs/deck-todo.md)). Pinyin with tone marks always: in notes on Taiwan with the readings of Taiwan's Ministry of Education (期 qí, 危 wéi), in all others with those of mainland China (北伐 Běifá). Wade–Giles where it is the established or historical form; Taiwanese Hokkien (Pe̍h-ōe-jī), Hakka, Indigenous or Japanese forms where they matter. `name` stays the established English name. Check every form against the English and the Chinese Wikipedia (Taiwan variant) and leave out what you cannot verify. Translations keep the same line. These notes need no IPA.

#### Pronunciation Guidelines

For names whose pronunciation is not intuitive for English speakers, add the IPA pronunciation at the end of the notes field. Format: `Language: [IPA transcription]`

Examples:
- Giuseppe Mazzini: `Italian: [dʒuˈzɛppe matˈtsiːni]`
- Klemens von Metternich: `German: [ˈkleːmɛns fɔn ˈmɛtɐnɪç]`
- Maximilien Robespierre: `French: [maksimiljɛ̃ ʁɔbɛspjɛʁ]`

**When to add pronunciation:**
- Non-English names with unintuitive spelling (Italian, German, French, Hungarian, Russian, etc.)
- Names with silent letters or unusual letter combinations
- Names where English speakers commonly mispronounce

**When NOT to add pronunciation:**
- Common English names or anglicized versions
- Names that are pronounced as they are spelled in English

Examples of notes with context and pronunciation:
- For "Thermidorian Reaction": "Named after 9 Thermidor Year II in the French Republican Calendar (July 27, 1794). The Republican Calendar was adopted in 1793, replacing the Gregorian calendar with 12 months of 30 days each, named after natural phenomena. French: [teʁmidɔʁ]"
- For "Otto von Bismarck": "Bismarck began as an outspoken conservative firebrand but became famous for his pragmatic 'Realpolitik,' often outmaneuvering rivals through alliances, timing, and controlled crises. German: [ˈɔto fɔn ˈbɪsmaʁk]"

**Always consider adding notes** when creating or updating persons and events—they enrich the learning experience.

### Picture and Source Fields (Persons and Events)

Images and their licenses are provided or approved by the user. Do not add a picture without that. The sources of the text are your task: name them for every note you write.

For an image file from the user: `curl -s -F file=@image.jpg $API/api/uploads` returns an `upload_id`; then send a `set_picture` op (`note`, `upload_id`, optional `alt`), or `POST $API/api/notes/<id>/picture` (multipart image + alt). Allowed: jpg, jpeg, png. Change only the description of an existing picture with `update_note` and the field `picture_alt`. The server names the file in `src/media/` and renames it with the note.

`source_license` has three parts separated by `<br><br>`:
1. **Author**: Who wrote the text (e.g., "Claude")
2. **Sources**: What the facts of the text were checked against: books, papers, Wikipedia pages with links. Name only what you or the user read. For a work that you know only through another source, add "cited by" or "cited in"
3. **Image attribution**: Link to source and license provided by user

```
Claude<br><br>Sources: Stephan Thome, <i>Schmales Gewässer, gefährliche Strömung</i> (Suhrkamp, 2024); Wikipedia: <a href="https://en.wikipedia.org/wiki/...">Korean War</a><br><br>Image: <a href="https://commons.wikimedia.org/wiki/File:...">Wikimedia Commons</a> (Public domain)
```

### QA (Question & Answer)
- `question`: The question to ask
- `answer`: The expected answer
- `tags`, `notes`, `source_license`: Same as above

### Cloze
- `text`: Text with Anki cloze deletions `{{c1::text}}` or `{{c1::text::hint}}`
- Must have at least one cloze deletion starting at c1
- `tags`, `notes`, `source_license`: Same as above

## Cloze Syntax

Valid cloze formats:
- `{{c1::answer}}` - Basic cloze
- `{{c1::answer::hint}}` - Cloze with hint
- Multiple clozes: `{{c1::first}} and {{c2::second}}`

Examples:
```
"{{c1::Napoleon}} was emperor of {{c2::France}}."
"The {{c1::Treaty of Westphalia::1648}} ended the {{c2::Thirty Years' War}}."
```

## Workflow for Adding New Entities

1. **Search** for duplicates (`/api/notes?q=`), with several spellings.
2. **Find related** notes: `/api/notes/<id>/candidates` for an existing note, or the SQL query by year range for a new one.
3. **Check tags** in `/api/tags`.
4. **Create** the note and its relations in one changeset, dry run first.
5. **Verify** with `GET /api/notes/<id>` and `jj diff`.

## Relationship Guidelines

Relationships should be:
- **Directional**: Source -> Target with a description
- **Verbose and contextual**: Describe the relationship's historical significance, not just the connection type
- **Historical**: Focus on significant historical connections
- **Non-duplicative**: Don't repeat information already in "known_for"/"summary" or vice versa

### When to Add Reverse Relationships

**General rule: every relation has both directions (A → B and B → A), each with its own description.** Storage has no limit. Only the important ones have a limit, because they go on the Anki card: at most 5 related people, 5 related events and 5 related periods per note (`important`). So do not leave a reverse out because it is less important; store it with `"important": false`.

**Example of asymmetric significance:**
- Franz Ferdinand -> his assassination: "was killed in this event that triggered World War I". The defining event of his life: `important`.
- World War I -> the assassination: a real fact about the war, but other events can matter more. Compare it with the other relations of the war before you mark it as `important`.

**Exception: one-way on purpose.** Skip the reverse when B is only the background of A, so that the reverse says nothing about B. Tests: "Would a good article about B mention A?" and "Can I write the description without 'also happened during'?" Two times no: mark it with `"one_way": true` on `set_relation` (A → B). It is then no longer listed as missing. Examples: Congress of Angostura → Victorian Era ("contemporary period"), Haydn → Age of Enlightenment (cultural climate). A later reverse relation removes the mark. QA and cloze cannot be targets, so they need no mark.

**IMPORTANT: Write detailed, contextual relationship descriptions.** Short descriptions like "led" or "participated in" are insufficient. Instead, explain the nature and significance of the relationship.

Examples of good relationship descriptions:
- Bad: "was advisor to"
- Good: "conservative advisor who guided Alexander III's autocratic governance"

- Bad: "fought against"
- Good: "rival-turned-ally-turned-opponent whose conflicts with Russia shaped Alexander's reign"

- Bad: "participated in"
- Good: "promoted Russian industrialization through protective tariffs and initiated the Trans-Siberian Railway in 1891"

- Bad: "was father of"
- Good: "father whose assassination brought Alexander III to power and shaped his reactionary policies"

`reverse_description` on `set_relation` creates the other direction in the same changeset. Common patterns:
- Person -> Person: "was teacher of", "married", "succeeded", "defeated"
- Person -> Event: "led", "participated in", "caused", "died during"
- Event -> Person: "resulted in rise of", "led to death of"
- Event -> Event: "caused", "preceded", "was part of"
