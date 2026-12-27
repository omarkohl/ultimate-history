export interface TagCount {
  /** The full tag, as in an Anki search. */
  tag: string;
  notes: number;
}

const order = (tag: string): number => {
  const century = /(\d+)\w\w_(Century|Millennium)(_BCE)?$/.exec(tag);
  if (!century) {
    return tag.endsWith("Prehistory") ? -Infinity : 0;
  }
  const size = century[2] === "Millennium" ? 10 : 1;
  return Number(century[1]) * size * (century[3] ? -1 : 1);
};

/** The tags of one category with their number of notes; a tag includes its parts. */
export function countTags(
  notes: { tags: string[] }[],
  category: string,
): TagCount[] {
  const counts = new Map<string, number>();
  for (const note of notes) {
    const found = new Set<string>();
    for (const tag of note.tags) {
      const parts = tag.split("::");
      if (parts[1] === category) {
        parts
          .slice(2)
          .forEach((_, i) => found.add(parts.slice(0, i + 3).join("::")));
      }
    }
    for (const tag of found) {
      counts.set(tag, (counts.get(tag) ?? 0) + 1);
    }
  }
  return [...counts]
    .map(([tag, count]) => ({ tag, notes: count }))
    .sort((a, b) => order(a.tag) - order(b.tag) || (a.tag < b.tag ? -1 : 1));
}

/** The names of the tags in a file of `src/languages/`. */
export const tagNames = (yaml: string): Map<string, string> =>
  new Map(
    [...yaml.matchAll(/^ {2}"(UH::[^"]+)": "(UH::[^"]+)"$/gm)].map(
      ([, english = "", own = ""]) => [english, own],
    ),
  );
