import type { Note } from "./api";
import { yearOf } from "./axis";
import { showDate } from "./dates";
import { messages } from "./messages";

export const THIS_YEAR = new Date().getFullYear();
/** An older person without a date of death is a fossil or a gap in the data. */
const MAX_AGE = 120;

function isLiving(n: Note, thisYear: number): boolean {
  const born = yearOf(n.date_start);
  return (
    n.type === "person" &&
    n.date_end === "" &&
    born !== null &&
    born > thisYear - MAX_AGE
  );
}

export function endOf(n: Note, thisYear: number): number | null {
  return yearOf(n.date_end) ?? (isLiving(n, thisYear) ? thisYear + 1 : null);
}

export function dateRange(n: Note, thisYear: number, dash = "–"): string {
  return isLiving(n, thisYear)
    ? messages().time.born(showDate(n.date_start))
    : [n.date_start, n.date_end]
        .filter((d) => d !== "")
        .map(showDate)
        .join(dash);
}
