import type { Note, NoteType, Relation } from "./api";
import { inPeriod, yearOf, type Period, type Span } from "./axis";
import { findGaps, type GapKind, type Gaps } from "./gaps";
import { categoryOf } from "./tags";

/** The one filter of the app: the list and the timeline both use it. */
export interface NoteFilter {
  text: string;
  types: NoteType[];
  tags: string[];
  period: Period | null;
  gap: GapKind | null;
}

export const NO_FILTER: NoteFilter = {
  text: "",
  types: [],
  tags: [],
  period: null,
  gap: null,
};

export const NOTE_TYPES: NoteType[] = [
  "person",
  "event",
  "qa",
  "cloze",
  "period",
];

export const TYPE_LABELS: Record<NoteType, string> = {
  person: "Persons",
  event: "Events",
  qa: "QA",
  cloze: "Cloze",
  period: "Periods",
};

export const isFiltered = (f: NoteFilter) =>
  f.text.trim() !== "" ||
  f.types.length > 0 ||
  f.tags.length > 0 ||
  f.period !== null ||
  f.gap !== null;

export function toggled<T>(values: T[], value: T): T[] {
  return values.includes(value)
    ? values.filter((v) => v !== value)
    : [...values, value];
}

/** What a filter needs to know about the notes besides their own fields. */
export interface FilterContext {
  spans: Map<string, Span[]>;
  gaps: Gaps;
}

export function filterContext(
  notes: Note[],
  relations: Relation[],
): FilterContext {
  const spans = new Map<string, Span[]>();
  for (const n of notes) {
    const start = yearOf(n.date_start);
    const end = yearOf(n.date_end);
    const first = start ?? end;
    if (first !== null) {
      const last = n.type === "period" ? (end ?? Infinity) : end;
      spans.set(n.guid, [{ start: first, end: last }]);
    }
  }
  const cards = new Set(notes.filter((n) => isCard(n.type)).map((n) => n.guid));
  for (const r of relations) {
    if (cards.has(r.source_guid)) {
      spans.set(r.source_guid, [
        ...(spans.get(r.source_guid) ?? []),
        ...(spans.get(r.target_guid) ?? []),
      ]);
    }
  }
  return { spans, gaps: findGaps(notes, relations) };
}

/** Questions and clozes have no dates: they take those of their notes. */
export const isCard = (type: NoteType) => type === "qa" || type === "cloze";

const hasTag = (n: Note, tag: string) =>
  n.tags.some((t) => t === tag || t.startsWith(`${tag}::`));

function haystack(n: Note): string {
  return [n.name, n.question, n.text].join("\n").toLowerCase();
}

/** Values of one kind (types, tags of one category) are alternatives; each kind must match. */
export function filterNotes(
  notes: Note[],
  { text, types, tags, period, gap }: NoteFilter,
  { spans, gaps }: FilterContext,
): Note[] {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  const categories = [...new Set(tags.map(categoryOf))].map((c) =>
    tags.filter((t) => categoryOf(t) === c),
  );
  return notes.filter(
    (n) =>
      (types.length === 0 || types.includes(n.type)) &&
      categories.every((any) => any.some((t) => hasTag(n, t))) &&
      words.every((w) => haystack(n).includes(w)) &&
      (period === null ||
        (spans.get(n.guid) ?? []).some((s) => inPeriod(s, period))) &&
      (gap === null || gaps.get(n.guid)?.has(gap) === true),
  );
}

export function countTypes(
  notes: Note[],
  filter: NoteFilter,
  context: FilterContext,
): Record<NoteType, number> {
  const counts = { person: 0, event: 0, qa: 0, cloze: 0, period: 0 };
  for (const n of filterNotes(notes, { ...filter, types: [] }, context)) {
    counts[n.type] += 1;
  }
  return counts;
}
