import type { Snapshot } from "./api";
import { formatPeriod, yearOf, type Period } from "./axis";
import { tagLabel } from "./tags";

type RawPeriod = Snapshot["periods"][number];

export interface NamedPeriod extends Period {
  name: string;
  region: string;
  description: string;
}

/** The periods by time; one without an end lasts until this year. */
export function namedPeriods(
  periods: RawPeriod[],
  thisYear: number,
): NamedPeriod[] {
  return periods
    .flatMap(({ name, start, end, region, description }) => {
      const from = yearOf(start);
      const last = yearOf(end) ?? thisYear;
      return from === null
        ? []
        : [
            {
              name,
              from: Math.floor(from),
              to: Math.floor(last) + 1,
              region: tagLabel(region),
              description,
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
