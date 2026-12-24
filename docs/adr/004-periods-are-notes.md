# ADR 004: Periods Are Notes, Separate from Events

* **Status:** Accepted
* **Date:** 2026-12
* **Builds on:** [ADR 002](002-local-webapp-csv-write-through.md)

## Context

Named periods ("Bronze Age", "Edo period") were reference data: read-only in the app and not in Anki.
Curators need to edit them, and learners need them as a frame for persons and events.

## Decision

- **A period is a fifth note type** (`src/data/period.csv`), edited like the others. Cards: name to
  dates, name to summary, summary to name.
- **The line to events:** an event *happened*. It has actors, causes and results. A period is a *name*
  that historians give to a span of time: things happen *in* it, and its limits are a convention.
  Test: "What caused it, and who took part?" has a good answer for an event (Thirty Years' War), not for
  a period (Early modern period).
- **A source is required**, because the limits are a convention. The region in the name or in the tags
  says where they hold.
- **An empty end means "until today"**, not "unknown" or "one date" as for an event.
- **No Period tags.** The dates say the time; the Holocene would need more than 50 tags.
- **A period can relate to persons and events, but is not a target.** Else each note could relate to
  its periods, which the dates say already.

## Alternatives Considered

- **Events with a mark:** no new note type in Anki, but wrong questions ("Historical event: Bronze Age")
  and two meanings of an empty end date.
- **Reference data only:** the state before. It needs edits by hand and gives no cards.

## Consequences

- Anki gets a new note type. A change of a name or date is a normal edit.
- Some long events are near the line (Pax Romana, Victorian Era). They stay events while other notes
  relate to them.
