import { NOTE_TYPES, TYPE_LABELS, type NoteFilter } from "./filter";
import { findPeriods, periodLabel, type NamedPeriod } from "./periods";
import { categoryOf, findTags, type TagGroup } from "./tags";
import { parsePeriod } from "./years";

export interface Suggestion {
  id: string;
  group: string;
  label: string;
  count: number | null;
  /** The filter with this criterion in place of the typed text. */
  apply: (filter: NoteFilter) => NoteFilter;
}

/** Every criterion that a text can mean, so one field is enough to find them. */
export function suggest(
  text: string,
  filter: NoteFilter,
  tags: TagGroup[],
  periods: NamedPeriod[],
): Suggestion[] {
  const query = text.trim().toLowerCase();
  if (query === "") {
    return [];
  }
  const types = NOTE_TYPES.filter(
    (t) =>
      !filter.types.includes(t) &&
      TYPE_LABELS[t].toLowerCase().startsWith(query),
  );
  const period = parsePeriod(query);
  const sameTime =
    period?.from === filter.period?.from && period?.to === filter.period?.to;
  return [
    ...types.map((type) => ({
      id: type,
      group: "Type",
      label: TYPE_LABELS[type],
      count: null,
      apply: (f: NoteFilter) => ({
        ...f,
        text: "",
        types: [...f.types, type],
      }),
    })),
    ...(period === null || sameTime
      ? []
      : [
          {
            id: "years",
            group: "Time",
            label: periodLabel(period),
            count: null,
            apply: (f: NoteFilter) => ({ ...f, text: "", period }),
          },
        ]),
    ...findPeriods(periods, query)
      .filter((p) => p.name !== filter.period?.name)
      .map((p) => ({
        id: `period ${p.name}`,
        group: "Time",
        label: periodLabel(p),
        count: null,
        apply: (f: NoteFilter) => ({ ...f, text: "", period: p }),
      })),
    ...findTags(tags, query)
      .filter((t) => !filter.tags.includes(t.tag))
      .map((t) => ({
        id: t.tag,
        group: categoryOf(t.tag),
        label: t.label,
        count: t.count,
        apply: (f: NoteFilter) => ({
          ...f,
          text: "",
          tags: [...f.tags, t.tag],
        }),
      })),
  ];
}
