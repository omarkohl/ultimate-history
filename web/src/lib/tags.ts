import type { Note } from "./api";

export interface TagGroup {
  category: string;
  tags: { tag: string; label: string }[];
}

export function tagGroups(notes: Note[]): TagGroup[] {
  const used = new Set<string>();
  for (const tag of notes.flatMap((n) => n.tags)) {
    const parts = tag.split("::");
    for (let i = 3; i <= parts.length; i++) {
      used.add(parts.slice(0, i).join("::"));
    }
  }
  const groups = new Map<string, TagGroup>();
  for (const tag of [...used].sort()) {
    const [, category = "", ...names] = tag.split("::");
    const group = groups.get(category) ?? { category, tags: [] };
    group.tags.push({ tag, label: names.join(" › ").replaceAll("_", " ") });
    groups.set(category, group);
  }
  return [...groups.values()];
}
