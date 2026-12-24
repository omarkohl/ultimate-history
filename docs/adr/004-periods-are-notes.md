# ADR 004: Periods Are Notes, Separate from Events

* **Status:** Accepted
* **Date:** 2026-12
* **Builds on:** [ADR 002](002-local-webapp-csv-write-through.md)

## Context

Named periods ("Bronze Age", "Edo period") were reference data: read-only in the app and not in Anki.
Curators need to edit them, and learners need them as a frame for persons and events.

## Decision

- **A period is a fifth note type** (`src/data/period.csv`), edited like the others. Cards: name to
  dates, name to summary, summary to name, name to one important person, to one important event and to
  one period before, after or around it. A card without relations does not exist. A picture is optional.
- **The line to events:** an event *happened*. It has actors, causes and results. A period is a *name*
  that historians give to a span of time: things happen *in* it, and its limits are a convention.
  Test: "What caused it, and who took part?" has a good answer for an event (Thirty Years' War), not for
  a period (Early modern period).
- **A source is required**, because the limits are a convention. The region in the name or in the tags
  says where they hold.
- **An empty end means "until today"**, not "unknown" or "one date" as for an event.
- **No Period tags.** The dates say the time; the Holocene would need more than 50 tags.
- **A period is a relation target like a person or an event.** Persons and events have own places for
  related periods (`related period 1–5`), shown on the backs of their cards; there is no extra card.
- **Relate a note to its period only if the text says more than the dates do** ("emperor whose death
  ended it", not "lived in it"). So the app does not ask for a relation back from a note to a period.
  Between two periods it does: "came before it" and "came after it" are both good answers.

## Alternatives Considered

- **Events with a mark:** no new note type in Anki, but wrong questions ("Historical event: Bronze Age")
  and two meanings of an empty end date.
- **Reference data only:** the state before. It needs edits by hand and gives no cards.

## Consequences

- Anki gets a new note type. A change of a name or date is a normal edit.
- Notes near the line can change their type and keep their GUID: Pax Romana, Victorian Era, Age of
  Enlightenment and Classical period (music) were events first. Users then need special update steps,
  and both note types need the same fields ([deck-updates.md](../deck-updates.md)).
- First, a period was no relation target, so that notes do not repeat what the dates say. But then the
  relations to those four would have been lost, and no card could ask about neighbors.
