import type { Note, NoteType } from "./api";

export interface ListFilter {
  type?: NoteType;
  tag?: string;
  text?: string;
}

function haystack(n: Note): string {
  return [n.name, n.question, n.text].join("\n").toLowerCase();
}

export function filterNotes(notes: Note[], filter: ListFilter): Note[] {
  const words = (filter.text ?? "").toLowerCase().split(/\s+/).filter(Boolean);
  const { type, tag } = filter;
  return notes.filter(
    (n) =>
      (type === undefined || n.type === type) &&
      (!tag || n.tags.some((t) => t === tag || t.startsWith(`${tag}::`))) &&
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
