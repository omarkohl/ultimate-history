import type { Note, Snapshot } from "./api";
import type { Language } from "./language";

export interface TagOption {
  tag: string;
  label: string;
  /** The name of its category. */
  group: string;
  /** Notes with this tag or a child of it. */
  count: number;
}

export interface TagGroup {
  category: string;
  tags: TagOption[];
}

export const categoryOf = (tag: string) => tag.split("::")[1] ?? "";

/** The translated name of each tag; the notes and the filter have the English one. */
export type TagNames = ReadonlyMap<string, string>;

const ENGLISH: TagNames = new Map();

/** Has the parents of the tags too: the filter offers them. */
export function tagNames(
  vocabulary: Snapshot["tags"],
  language: Language,
): TagNames {
  if (language === "en") {
    return ENGLISH;
  }
  const names = new Map<string, string>();
  for (const tag of vocabulary) {
    const own = tag.names[language];
    if (own !== undefined) {
      const parts = own.split("::");
      tag.name.split("::").forEach((_, i, all) => {
        names.set(
          all.slice(0, i + 1).join("::"),
          parts.slice(0, i + 1).join("::"),
        );
      });
    }
  }
  return names;
}

const words = (tag: string, from: number, to?: number) =>
  tag.split("::").slice(from, to).join(" › ").replaceAll("_", " ");

export const tagLabel = (tag: string, names: TagNames = ENGLISH) =>
  words(names.get(tag) ?? tag, 2);

export const tagCategory = (tag: string, names: TagNames = ENGLISH) =>
  words(names.get(tag) ?? tag, 1, 2);

/** The time filter does the work of these tags. */
const HIDDEN_CATEGORY = "Period";

export function tagGroups(
  notes: Note[],
  names: TagNames = ENGLISH,
): TagGroup[] {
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
  for (const tag of [...counts.keys()].sort()) {
    const category = categoryOf(tag);
    if (category === HIDDEN_CATEGORY) {
      continue;
    }
    const group = groups.get(category) ?? { category, tags: [] };
    group.tags.push({
      tag,
      label: tagLabel(tag, names),
      group: tagCategory(tag, names),
      count: counts.get(tag) ?? 0,
    });
    groups.set(category, group);
  }
  return [...groups.values()];
}

export function findTags(groups: TagGroup[], query: string): TagOption[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return groups.flatMap((g) =>
    g.tags.filter((t) => {
      const text = `${t.group} ${t.label}`.toLowerCase();
      return words.every((w) => text.includes(w));
    }),
  );
}
