import type { Period } from "./axis";
import { languageStore } from "./language";

const MILLION = String.raw`million(?:en)?|mill[oó]n(?:es)?|milh(?:[aã]o|[oõ]es)|mio\.?|mill\.?|m`;
const BILLION = String.raw`mil\s+mil(?:lones|h[oõ]es)|milliarden?|mrd\.?|billion|bn|b(?!c)`;
const BCE = String.raw`bce|bc|v\.?\s*chr\.?|v\.?\s*u\.?\s*z\.?|a\.?\s*(?:e\.?\s*)?c\.?`;
const CE = String.raw`ce|ad|n\.?\s*chr\.?|d\.?\s*(?:e\.?\s*)?c\.?`;
const YEAR = new RegExp(
  String.raw`^(\d+(?:[.,\s]\d+)*)\s*(?:(${BILLION})|(${MILLION}))?\s*(?:(${BCE})|${CE})?$`,
  "i",
);
const CENTURY = new RegExp(
  String.raw`^(?:(\d+)(?:(?:st|nd|rd|th) cent(?:ury)?|\.\s*(?:jh\.?|jahrhundert))|(?:siglo|s[eé]culo)\s+([ivx]+|\d+))\s*(${BCE})?$`,
  "i",
);

function numberOf(digits: string, scaled: boolean): number {
  const compact = digits.replace(/\s/g, "");
  if (!scaled && /^\d{1,3}([.,]\d{3})+$/.test(compact)) {
    return Number(compact.replace(/[.,]/g, ""));
  }
  const english = languageStore.getState().ui === "en";
  return Number(
    english
      ? compact.replaceAll(",", "")
      : compact.replaceAll(".", "").replace(",", "."),
  );
}

/** A year as people type it; millions and billions are always BCE. */
export function parseYear(text: string): number | null {
  const m = YEAR.exec(text.trim());
  if (!m) {
    return null;
  }
  const [, digits = "", billion, million, bce] = m;
  const factor = billion ? 1e9 : million ? 1e6 : 1;
  const year = Math.round(numberOf(digits, factor > 1) * factor);
  return year === 0 || Number.isNaN(year)
    ? null
    : factor > 1 || bce
      ? -year
      : year;
}

export function yearsToPeriod(a: number, b: number): Period {
  return { from: Math.min(a, b), to: Math.max(a, b) + 1 };
}

const ROMAN: Record<string, number> = { i: 1, v: 5, x: 10 };

function romanOf(text: string): number {
  const values = Array.from(text.toLowerCase(), (c) => ROMAN[c] ?? 0);
  return values.reduce(
    (sum, v, i) => (v < (values[i + 1] ?? 0) ? sum - v : sum + v),
    0,
  );
}

function parseCentury(text: string): Period | null {
  const [, number, name = "", bce] = CENTURY.exec(text.trim()) ?? [];
  const last = (Number(number ?? name) || romanOf(name)) * 100;
  if (last === 0) {
    return null;
  }
  return bce ? yearsToPeriod(-last, 99 - last) : yearsToPeriod(last - 99, last);
}

/** "1848", "1789-1815", "500-400 BCE" or "17th century", also in German, Spanish or Portuguese. */
export function parsePeriod(text: string): Period | null {
  const century = parseCentury(text);
  if (century) {
    return century;
  }
  const parts = text.trim().split(/\s*[-–]\s*|\s+(?:to|bis|a|hasta|até)\s+/i);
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
