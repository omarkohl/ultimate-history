import Fuse from "fuse.js";
import type { Note } from "./api";
import { messages } from "./messages";
import { titleOf } from "./text";

export interface PaletteAction {
  id: string;
  label: string;
}

export interface PaletteEntry {
  kind: "action" | "note";
  id: string;
  label: string;
  detail: string;
}

export function paletteEntries(
  notes: Note[],
  actions: PaletteAction[],
): PaletteEntry[] {
  return [
    ...actions.map((a) => ({
      kind: "action" as const,
      id: a.id,
      label: a.label,
      detail: messages().palette.action,
    })),
    ...notes.map((n) => ({
      kind: "note" as const,
      id: n.id,
      label: titleOf(n),
      detail: messages().type[n.type],
    })),
  ];
}

const fuses = new WeakMap<PaletteEntry[], Fuse<PaletteEntry>>();

export function searchPalette(
  entries: PaletteEntry[],
  query: string,
  limit = 50,
): PaletteEntry[] {
  if (query.trim() === "") {
    return entries.slice(0, limit);
  }
  let fuse = fuses.get(entries);
  if (!fuse) {
    fuse = new Fuse(entries, { keys: ["label"], threshold: 0.4 });
    fuses.set(entries, fuse);
  }
  return fuse.search(query, { limit }).map((r) => r.item);
}
