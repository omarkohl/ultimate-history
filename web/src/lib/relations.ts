import type { ApiErrorItem, Changeset, Note, NoteType, Relation } from "./api";
import type { GroupType } from "./kinds";
import { messages } from "./messages";
import type { ApplyOutcome } from "./store";
import { showDate } from "./dates";

export const MAX_IMPORTANT = 5;
const TARGET_TYPES: NoteType[] = ["person", "event", "period"];

/** Relations that need none back: a card has no place for it, a period has the dates. */
export const isAbout = (g: RelationGroup) =>
  g.type === "period" || g.type === "card";

export interface RelationGroup {
  type: GroupType;
  relations: Relation[];
  important: number;
}

export interface RelationGroups {
  outgoing: RelationGroup[];
  /** Only those without a relation back. */
  incoming: RelationGroup[];
  hint: string | null;
}

export function relationGroups(
  relations: Relation[],
  byGuid: Map<string, Note>,
  guid: string,
): RelationGroups {
  const group = (
    list: Relation[],
    other: (r: Relation) => string,
  ): RelationGroup[] => {
    const typeOf = (r: Relation): GroupType => {
      const type = byGuid.get(other(r))?.type;
      return type === "person" || type === "event" || type === "period"
        ? type
        : "card";
    };
    return (["person", "event", "period", "card"] as const).flatMap((type) => {
      const same = list.filter((r) => typeOf(r) === type);
      const important = same.filter((r) => r.important);
      const rest = same.filter((r) => !r.important);
      return same.length === 0
        ? []
        : [
            {
              type,
              relations: [...important, ...rest],
              important: important.length,
            },
          ];
    });
  };
  const outgoing = group(
    relations.filter((r) => r.source_guid === guid),
    (r) => r.target_guid,
  );
  const room = outgoing
    .map((g) =>
      Math.min(MAX_IMPORTANT - g.important, g.relations.length - g.important),
    )
    .reduce((sum, n) => sum + n, 0);
  return {
    outgoing,
    incoming: group(
      relations.filter(
        (r) =>
          r.target_guid === guid && !reverseOf(relations, r.source_guid, guid),
      ),
      (r) => r.source_guid,
    ),
    hint: room > 0 ? messages().relation.hasRoom(room) : null,
  };
}

export function targetLabel(note: Note): string {
  const dates = [note.date_start, note.date_end]
    .filter((d) => d !== "")
    .map(showDate);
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
      label:
        (counts.get(label) ?? 0) > 1
          ? `${label} [${messages().type[note.type]}]`
          : label,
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
  options: {
    important?: boolean;
    oneWay?: boolean;
    reverse?: string;
    translations?: Record<string, string>;
    checked?: Record<string, boolean>;
  },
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
      ...(options.translations && { translations: options.translations }),
      ...(options.checked && { checked: options.checked }),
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

/** A period names its persons and events; their dates already tell the period. */
export function needsReverse(source: NoteType, target: NoteType): boolean {
  return canHaveReverse(source) && (source !== "period" || target === "period");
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
    return messages().relation.self;
  }
  if (match && outgoing.some((r) => r.target_guid === match.guid)) {
    return messages().relation.already(label);
  }
  return messages().relation.choose;
}

export function addNotice(
  relations: Relation[],
  target: string,
): string | null {
  const added = relations.find((r) => r.target_guid === target);
  return added && !added.important
    ? messages().relation.notImportant(MAX_IMPORTANT)
    : null;
}

export type ErrorsByKey = Record<string, ApiErrorItem[]>;

/** A success can make room on the card, so it also ends "card is full" errors. */
export function withOutcome(
  errors: ErrorsByKey,
  key: string,
  outcome: ApplyOutcome,
): ErrorsByKey {
  const rest = Object.fromEntries(
    Object.entries(errors).filter(([k]) => k !== key),
  );
  return outcome.ok
    ? Object.fromEntries(
        Object.entries(rest).filter(
          ([, list]) => !list.some((e) => e.code === "no_free_slot"),
        ),
      )
    : { ...rest, [key]: outcome.errors };
}
