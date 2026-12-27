import type { Note, NoteType, Relation } from "./api";
import type { GapKind } from "./kinds";
import { MAX_IMPORTANT, canHaveReverse, needsReverse } from "./relations";

export type { GapKind };
export type Gaps = Map<string, Set<GapKind>>;

export const TRANSLATION_GAPS: GapKind[] = [
  "missing-translation",
  "old-translation",
];

/** Translations are another task, so only the menu "To do" names them. */
export const isOfNote = (kind: GapKind) => !TRANSLATION_GAPS.includes(kind);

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
    if (out.length + into.length === 0) {
      found.add("no-relations");
    }
    if (
      canHaveReverse(n.type) &&
      into.some(
        (r) =>
          !r.one_way &&
          needsReverse(types.get(r.source_guid) ?? "qa", n.type) &&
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
    if (freeSlot("person") || freeSlot("event") || freeSlot("period")) {
      found.add("free-slots");
    }
    if (found.size > 0) {
      gaps.set(n.guid, found);
    }
  }
  return gaps;
}

export function countGaps(gaps: Gaps): Record<GapKind, number> {
  const counts: Record<GapKind, number> = {
    "no-relations": 0,
    "missing-reverse": 0,
    "free-slots": 0,
    "missing-english": 0,
    "missing-translation": 0,
    "old-translation": 0,
  };
  for (const kinds of gaps.values()) {
    for (const kind of kinds) {
      counts[kind] += 1;
    }
  }
  return counts;
}
