import type { Note } from "./api";
import { formatPeriod, yearOf, type Period } from "./axis";
import { tagLabel, type TagNames } from "./tags";
import { plainText } from "./text";

export interface NamedPeriod extends Period {
  guid: string;
  id: string;
  name: string;
  region: string;
  summary: string;
}

/** The periods by time; one without an end lasts until this year. */
export function namedPeriods(
  notes: Note[],
  thisYear: number,
  names?: TagNames,
): NamedPeriod[] {
  return notes
    .filter((n) => n.type === "period")
    .flatMap((n) => {
      const from = yearOf(n.date_start);
      const last = yearOf(n.date_end) ?? thisYear;
      const region = n.tags.find((t) => t.startsWith("UH::Region::"));
      return from === null
        ? []
        : [
            {
              guid: n.guid,
              id: n.id,
              name: plainText(n.name),
              from: Math.floor(from),
              to: Math.floor(last) + 1,
              region: region === undefined ? "" : tagLabel(region, names),
              summary: plainText(n.summary),
            },
          ];
    })
    .sort((a, b) => a.from - b.from || b.to - a.to);
}

export function periodLabel(period: Period): string {
  const years = formatPeriod(period);
  return period.name === undefined ? years : `${period.name} (${years})`;
}

export function findPeriods(
  periods: NamedPeriod[],
  query: string,
): NamedPeriod[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return periods.filter((p) =>
    words.every((w) => p.name.toLowerCase().includes(w)),
  );
}
