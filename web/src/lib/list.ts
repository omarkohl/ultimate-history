import type { Note, NoteType } from "./api";
import { categoryOf } from "./tags";

export interface ListFilter {
  type?: NoteType;
  tags?: readonly string[];
  text?: string;
}

export interface NoteFilter {
  text: string;
  tags: string[];
}

export const NO_FILTER: NoteFilter = { text: "", tags: [] };

export const isFiltered = (f: NoteFilter) =>
  f.text.trim() !== "" || f.tags.length > 0;

const hasTag = (n: Note, tag: string) =>
  n.tags.some((t) => t === tag || t.startsWith(`${tag}::`));

function haystack(n: Note): string {
  return [n.name, n.question, n.text].join("\n").toLowerCase();
}

/** Tags of one category are alternatives; each category must match. */
export function filterNotes(notes: Note[], filter: ListFilter): Note[] {
  const words = (filter.text ?? "").toLowerCase().split(/\s+/).filter(Boolean);
  const { type, tags = [] } = filter;
  const categories = [...new Set(tags.map(categoryOf))].map((c) =>
    tags.filter((t) => categoryOf(t) === c),
  );
  return notes.filter(
    (n) =>
      (type === undefined || n.type === type) &&
      categories.every((any) => any.some((t) => hasTag(n, t))) &&
      words.every((w) => haystack(n).includes(w)),
  );
}

export function stepId(
  notes: Note[],
  current: string | null,
  delta: 1 | -1,
): string | null {
  if (notes.length === 0) {
    return null;
  }
  const at = notes.findIndex((n) => n.id === current);
  const next = at === -1 ? (delta > 0 ? 0 : notes.length - 1) : at + delta;
  const clamped = Math.min(Math.max(next, 0), notes.length - 1);
  return notes[clamped]?.id ?? null;
}
