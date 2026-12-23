import type { Note } from "./api";

export interface TagOption {
  tag: string;
  label: string;
  /** Notes with this tag or a child of it. */
  count: number;
}

export interface TagGroup {
  category: string;
  tags: TagOption[];
}

export const categoryOf = (tag: string) => tag.split("::")[1] ?? "";

export const tagLabel = (tag: string) =>
  tag.split("::").slice(2).join(" › ").replaceAll("_", " ");

/** Centuries sort by time, all other tags by name. */
function timeOf(tag: string): number {
  const m = /::(\d+)[a-z]{2}_Century(_BCE)?$/.exec(tag);
  return m ? Number(m[1]) * (m[2] ? -1 : 1) : -Infinity;
}

function compareTags(a: string, b: string): number {
  const [x, y] = [timeOf(a), timeOf(b)];
  return categoryOf(a) !== categoryOf(b) || x === y ? (a < b ? -1 : 1) : x - y;
}

export function tagGroups(notes: Note[]): TagGroup[] {
  const counts = new Map<string, number>();
  for (const { tags } of notes) {
    const used = new Set<string>();
    for (const tag of tags) {
      const parts = tag.split("::");
      for (let i = 3; i <= parts.length; i++) {
        used.add(parts.slice(0, i).join("::"));
      }
    }
    for (const tag of used) {
      counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
  }
  const groups = new Map<string, TagGroup>();
  for (const tag of [...counts.keys()].sort(compareTags)) {
    const category = categoryOf(tag);
    const group = groups.get(category) ?? { category, tags: [] };
    group.tags.push({ tag, label: tagLabel(tag), count: counts.get(tag) ?? 0 });
    groups.set(category, group);
  }
  return [...groups.values()];
}

export function findTags(groups: TagGroup[], query: string): TagOption[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return groups.flatMap((g) =>
    g.tags.filter((t) => {
      const text = `${g.category} ${t.label}`.toLowerCase();
      return words.every((w) => text.includes(w));
    }),
  );
}

export function toggleTag(tags: string[], tag: string): string[] {
  return tags.includes(tag) ? tags.filter((t) => t !== tag) : [...tags, tag];
}
