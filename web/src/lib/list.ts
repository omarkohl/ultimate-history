import type { Note } from "./api";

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
