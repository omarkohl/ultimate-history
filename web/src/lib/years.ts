import type { Period } from "./axis";

const YEAR =
  /^(\d[\d,]*(?:\.\d+)?)\s*(million|m|billion|bn|b(?!c))?\s*(bce|bc|ce|ad)?$/i;

/** A year as people type it; millions and billions are always BCE. */
export function parseYear(text: string): number | null {
  const m = YEAR.exec(text.trim());
  if (!m) {
    return null;
  }
  const [, digits = "", unit = "", era = ""] = m;
  const factor = unit === "" ? 1 : /^m/i.test(unit) ? 1e6 : 1e9;
  const year = Math.round(Number(digits.replaceAll(",", "")) * factor);
  return year === 0 ? null : factor > 1 || /^b/i.test(era) ? -year : year;
}

export function yearsToPeriod(a: number, b: number): Period {
  return { from: Math.min(a, b), to: Math.max(a, b) + 1 };
}

function parseCentury(text: string): Period | null {
  const [, number, bce] =
    /^(\d+)(?:st|nd|rd|th) cent(?:ury)?( bce?)?$/i.exec(text.trim()) ?? [];
  const last = Number(number ?? 0) * 100;
  if (last === 0) {
    return null;
  }
  return bce ? yearsToPeriod(-last, 99 - last) : yearsToPeriod(last - 99, last);
}

/** "1848", "1789-1815", "500-400 BCE" or "17th century". */
export function parsePeriod(text: string): Period | null {
  const century = parseCentury(text);
  if (century) {
    return century;
  }
  const parts = text.trim().split(/\s*[-–]\s*|\s+to\s+/i);
  const [first = "", second] = parts;
  if (second === undefined || parts.length > 2) {
    const year = parts.length > 2 ? null : parseYear(first);
    return year === null ? null : yearsToPeriod(year, year);
  }
  const to = parseYear(second);
  const plain = /^[\d,.\s]+$/.test(first);
  const from = parseYear(
    plain && to !== null && to < 0 ? `${first} BCE` : first,
  );
  return from === null || to === null ? null : yearsToPeriod(from, to);
}
