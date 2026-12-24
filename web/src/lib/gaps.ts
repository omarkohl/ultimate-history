import type { Note, NoteType, Relation } from "./api";
import { MAX_IMPORTANT, canHaveReverse } from "./relations";

export type GapKind = "no-relations" | "missing-reverse" | "free-slots";
export type Gaps = Map<string, Set<GapKind>>;

export const GAP_LABELS: Record<GapKind, string> = {
  "no-relations": "No relations",
  "missing-reverse": "Missing reverse relation",
  "free-slots": "Room on the card",
};

export const GAP_HINTS: Record<GapKind, string> = {
  "no-relations": "Notes without any relation",
  "missing-reverse":
    "Another note has a relation to these notes, but there is none back, and it is not marked as one-way",
  "free-slots": `An Anki card shows at most ${String(MAX_IMPORTANT)} important persons and ${String(MAX_IMPORTANT)} important events. These notes have free places and stored relations that could fill them: mark those with a star.`,
};

/** What a curator can still add to each note. */
export function findGaps(notes: Note[], relations: Relation[]): Gaps {
  const types = new Map(notes.map((n) => [n.guid, n.type]));
  const outgoing = new Map<string, Relation[]>();
  const incoming = new Map<string, Relation[]>();
  for (const r of relations) {
    outgoing.set(r.source_guid, [...(outgoing.get(r.source_guid) ?? []), r]);
    incoming.set(r.target_guid, [...(incoming.get(r.target_guid) ?? []), r]);
  }
  const gaps: Gaps = new Map();
  for (const n of notes) {
    const out = outgoing.get(n.guid) ?? [];
    const into = incoming.get(n.guid) ?? [];
    const targets = new Set(out.map((r) => r.target_guid));
    const found = new Set<GapKind>();
    if (n.type !== "period" && out.length + into.length === 0) {
      found.add("no-relations");
    }
    if (
      canHaveReverse(n.type) &&
      into.some(
        (r) =>
          !r.one_way &&
          canHaveReverse(types.get(r.source_guid) ?? "qa") &&
          !targets.has(r.source_guid),
      )
    ) {
      found.add("missing-reverse");
    }
    const freeSlot = (type: NoteType) => {
      const same = out.filter((r) => types.get(r.target_guid) === type);
      const used = same.filter((r) => r.important).length;
      return used < MAX_IMPORTANT && used < same.length;
    };
    if (freeSlot("person") || freeSlot("event")) {
      found.add("free-slots");
    }
    if (found.size > 0) {
      gaps.set(n.guid, found);
    }
  }
  return gaps;
}

export function countGaps(gaps: Gaps): Record<GapKind, number> {
  const counts = { "no-relations": 0, "missing-reverse": 0, "free-slots": 0 };
  for (const kinds of gaps.values()) {
    for (const kind of kinds) {
      counts[kind] += 1;
    }
  }
  return counts;
}
