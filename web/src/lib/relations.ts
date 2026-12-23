import type { ApiErrorItem, Changeset, Note, NoteType, Relation } from "./api";
import type { ApplyOutcome } from "./store";

export const MAX_IMPORTANT = 5;
const TARGET_TYPES: NoteType[] = ["person", "event"];

export interface RelationGroups {
  important: Relation[];
  other: Relation[];
  incoming: Relation[];
  heading: string;
  hint: string | null;
}

function plural(n: number, word: string): string {
  return `${String(n)} ${word}${n === 1 ? "" : "s"}`;
}

export function relationGroups(
  relations: Relation[],
  byGuid: Map<string, Note>,
  guid: string,
): RelationGroups {
  const outgoing = relations.filter((r) => r.source_guid === guid);
  const important = outgoing.filter((r) => r.important);
  const other = outgoing.filter((r) => !r.important);
  const used = (type: NoteType) =>
    important.filter((r) => byGuid.get(r.target_guid)?.type === type).length;
  const free = (type: NoteType) => MAX_IMPORTANT - used(type);

  const freeSlots = free("person") + free("event");
  const candidates = other.filter((r) => {
    const type = byGuid.get(r.target_guid)?.type;
    return type !== undefined && free(type) > 0;
  }).length;
  const slotCount = (type: NoteType, word: string) =>
    `${String(used(type))}/${String(MAX_IMPORTANT)} ${word}`;
  return {
    important,
    other,
    incoming: relations.filter((r) => r.target_guid === guid),
    heading: `Important (${slotCount("person", "persons")}, ${slotCount("event", "events")})`,
    hint:
      freeSlots > 0 && candidates > 0
        ? `${plural(freeSlots, "free star")}, ${plural(candidates, "candidate")}`
        : null,
  };
}

export function targetLabel(note: Note): string {
  const dates = [note.date_start, note.date_end].filter((d) => d !== "");
  return dates.length > 0 ? `${note.name} (${dates.join("-")})` : note.name;
}

export function targetOptions(
  notes: Note[],
  guid: string,
  outgoing: Relation[],
): Note[] {
  const taken = new Set(outgoing.map((r) => r.target_guid));
  return notes.filter(
    (n) =>
      TARGET_TYPES.includes(n.type) && n.guid !== guid && !taken.has(n.guid),
  );
}

export function targetChoices(
  options: Note[],
): { label: string; note: Note }[] {
  const counts = new Map<string, number>();
  for (const n of options) {
    counts.set(targetLabel(n), (counts.get(targetLabel(n)) ?? 0) + 1);
  }
  return options.map((note) => {
    const label = targetLabel(note);
    return {
      label: (counts.get(label) ?? 0) > 1 ? `${label} [${note.type}]` : label,
      note,
    };
  });
}

export function reverseOf(
  relations: Relation[],
  source: string,
  target: string,
): Relation | undefined {
  return relations.find(
    (r) => r.source_guid === target && r.target_guid === source,
  );
}

function changeset(ops: Changeset["ops"]): Changeset {
  return { actor: "local", dry_run: false, ops };
}

export function setRelationChangeset(
  source: string,
  target: string,
  description: string,
  options: { important?: boolean; oneWay?: boolean; reverse?: string },
): Changeset {
  return changeset([
    {
      op: "set_relation",
      source: { guid: source },
      target: { guid: target },
      description,
      ...(options.important === undefined
        ? {}
        : { important: options.important }),
      ...(options.oneWay === undefined ? {} : { one_way: options.oneWay }),
      ...(options.reverse === undefined
        ? {}
        : { reverse_description: options.reverse }),
    },
  ]);
}

export function toggleAnkiChangeset(relation: Relation): Changeset {
  return setRelationChangeset(
    relation.source_guid,
    relation.target_guid,
    relation.description,
    { important: !relation.important },
  );
}

export function deleteRelationChangeset(
  source: string,
  target: string,
): Changeset {
  return changeset([
    {
      op: "delete_relation",
      source: { guid: source },
      target: { guid: target },
    },
  ]);
}

export function canHaveReverse(type: NoteType): boolean {
  return TARGET_TYPES.includes(type);
}

export function choiceProblem(
  text: string,
  notes: Note[],
  guid: string,
  outgoing: Relation[],
): string {
  const label = text.trim();
  const match = notes.find(
    (n) => TARGET_TYPES.includes(n.type) && targetLabel(n) === label,
  );
  if (match?.guid === guid) {
    return "A note cannot relate to itself";
  }
  if (match && outgoing.some((r) => r.target_guid === match.guid)) {
    return `"${label}" is already related`;
  }
  return "Choose a person or event from the list";
}

export function addNotice(
  relations: Relation[],
  target: string,
): string | null {
  const added = relations.find((r) => r.target_guid === target);
  return added && !added.important
    ? "Added to Other: no free star for this type."
    : null;
}

export type ErrorsByKey = Record<string, ApiErrorItem[]>;

export function withOutcome(
  errors: ErrorsByKey,
  key: string,
  outcome: ApplyOutcome,
): ErrorsByKey {
  const rest = Object.fromEntries(
    Object.entries(errors).filter(([k]) => k !== key),
  );
  return outcome.ok ? rest : { ...rest, [key]: outcome.errors };
}
