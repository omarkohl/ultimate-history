import { DATE, MONTHS } from "./dates";
import { languageStore, type Language } from "./language";

const EDGE_PX = 24;
/** Browsers cannot scroll an element of any width; CSS lengths lose precision. */
const MAX_PX = 2_000_000;
const MIN_TICK_PX = 60;
/** Long labels: "300,000 BCE". */
const MIN_LONG_TICK_PX = 90;
/** Exact years in deep time: "4.00000002B BCE". */
const MIN_EXACT_TICK_PX = 130;
/** Years ago from which the logarithmic axis starts to compress time. */
const NEAR_YEARS = 10;
const STEPS = [1, 2, 5, 10, 25, 50, 100, 200, 500];

export interface Axis {
  log: boolean;
  /** The first year with a place; a near view does not reach all time. */
  from: number;
  /** The year at the end. */
  to: number;
  /** The width at scale 1, without the edges. */
  length: number;
  position: (year: number) => number;
}

export interface Tick {
  year: number;
  label: string;
  at: number;
}

export function yearOf(raw: string): number | null {
  const m = DATE.exec(raw);
  if (!m) {
    return null;
  }
  const [, , day = "1", month = "January", digits = "", bce] = m;
  const year = Number(digits.replaceAll(",", ""));
  const part = MONTHS.indexOf(month) / 12 + (Number(day) - 1) / 372;
  return (bce ? -year : year) + part;
}

export function px(at: number, scale: number): number {
  return EDGE_PX + at * scale;
}

/** Every year has the same width; a near view covers only the time around a year. */
export function buildLinearAxis(
  oldest: number,
  now: number,
  scale: number,
  around = now,
): Axis {
  const years = MAX_PX / scale;
  const from = Math.floor(
    Math.max(oldest, Math.min(around - years / 2, now - years)),
  );
  const to = Math.min(now, Math.ceil(from + years));
  return {
    log: false,
    from,
    to,
    length: to - from,
    position: (year) => Math.min(Math.max(year, from), to) - from,
  };
}

/** Whether the axis goes on for a screen on both sides of the year. */
export function hasRoom(
  axis: Axis,
  [oldest, now]: [number, number],
  year: number,
  years: number,
): boolean {
  return (
    (axis.from <= oldest || year - axis.from >= years) &&
    (axis.to >= now || axis.to - year >= years)
  );
}

/** Each power of ten of years ago gets the same width, so all time is visible. */
export function buildLogAxis(from: number, now: number): Axis {
  const powers = (year: number) => Math.log10(now - year + NEAR_YEARS);
  const whole = powers(from);
  return {
    log: true,
    from,
    to: now,
    length: whole - powers(now),
    position: (year) => whole - powers(Math.min(Math.max(year, from), now)),
  };
}

/** How wide one year is at this place. */
export function yearWidth(axis: Axis, year: number, scale: number): number {
  return axis.log ? scale / (Math.LN10 * (axis.to - year + NEAR_YEARS)) : scale;
}

export function axisSize(axis: Axis, scale: number): number {
  return axis.length * scale + 2 * EDGE_PX;
}

/** The inverse of `position`: the year at a pixel. */
export function yearAt(axis: Axis, x: number, scale: number): number {
  const along = Math.min(Math.max((x - EDGE_PX) / scale, 0), axis.length);
  return axis.log
    ? axis.to + NEAR_YEARS - 10 ** (axis.length - along) * NEAR_YEARS
    : axis.from + along;
}

export interface Period {
  from: number;
  /** The first year after the period. */
  to: number;
  name?: string;
}

export interface Span {
  start: number;
  end: number | null;
}

export function inPeriod({ start, end }: Span, { from, to }: Period): boolean {
  return start < to && (end ?? start) >= from;
}

const roundStep = (years: number) =>
  STEPS.find((s) => s >= years) ??
  [1, 2, 5, 10]
    .map((n) => n * 10 ** Math.floor(Math.log10(years)))
    .find((s) => s >= years) ??
  years;

export function formatPeriod({ from, to }: Period): string {
  const [first, last] = [formatYear(from), formatYear(to - 1)];
  return first === last ? first : `${first}–${last}`;
}

/** Only as exact as the view: nobody reads single years in a view of millions. */
export function formatSeen({ from, to }: Period): string {
  const rounded = (year: number) => {
    const size = Math.max(Math.min(to - from, Math.abs(year)), 1);
    const step = Math.max(10 ** (Math.floor(Math.log10(size)) - 3), 1);
    return Math.round(Math.floor(year) / step) * step;
  };
  return formatPeriod({
    from: rounded(from),
    to: rounded(Math.ceil(to) - 1) + 1,
  });
}

interface YearStyle {
  bce: string;
  thousands: string;
  /** From one million years on. */
  scaled: (years: number) => string;
}

const comma = (n: number) => String(n).replace(".", ",");

const YEARS: Record<Language, YearStyle> = {
  en: {
    bce: "BCE",
    thousands: ",",
    scaled: (n) => (n >= 1e9 ? `${String(n / 1e9)}B` : `${String(n / 1e6)}M`),
  },
  de: {
    bce: "v. Chr.",
    thousands: ".",
    scaled: (n) =>
      n >= 1e9 ? `${comma(n / 1e9)} Mrd.` : `${comma(n / 1e6)} Mio.`,
  },
  es: {
    bce: "a. C.",
    thousands: "\u00a0",
    scaled: (n) => `${comma(n / 1e6)} M`,
  },
  pt: {
    bce: "a. C.",
    thousands: "\u00a0",
    scaled: (n) => `${comma(n / 1e6)} M`,
  },
};

export function formatYear(place: number): string {
  const year = Math.floor(place);
  if (year >= 0) {
    return String(Math.max(year, 1));
  }
  const { bce, thousands, scaled } = YEARS[languageStore.getState().ui];
  const n = -year;
  const number =
    n >= 1_000_000
      ? scaled(n)
      : n >= 10_000
        ? n.toLocaleString("en-US").replaceAll(",", thousands)
        : String(n);
  return `${number} ${bce}`;
}

function tickStep(scale: number, first = 0): number {
  if (first <= -1_000_000) {
    return roundStep(MIN_EXACT_TICK_PX / scale);
  }
  const step = roundStep(MIN_TICK_PX / scale);
  return step < 1000 ? step : roundStep(MIN_LONG_TICK_PX / scale);
}

const POWERS = [9, 8, 7, 6, 5, 4];
const powersOfTen = (factors: number[]) =>
  factors.flatMap((f) => POWERS.map((e) => -f * 10 ** e));

/** Round years, the roundest first, each one only where it has room. */
function logTicks(axis: Axis, scale: number): Tick[] {
  const { from: first, to: now } = axis;
  const taken = new Map<number, number>();
  const kept: Tick[] = [];
  const offer = (year: number) => {
    const at = axis.position(year);
    const x = px(at, scale);
    const cell = Math.floor(x / MIN_LONG_TICK_PX);
    const free = [cell - 1, cell, cell + 1].every(
      (c) => Math.abs((taken.get(c) ?? Infinity) - x) >= MIN_LONG_TICK_PX,
    );
    if (free && year >= first && year < now) {
      taken.set(cell, x);
      kept.push({ year, label: formatYear(year), at });
    }
  };
  powersOfTen([1]).forEach(offer);
  const steps = [1000, 500, 100, 50, 10, 5, 1].filter(
    (s) => s * yearWidth(axis, now, scale) >= MIN_LONG_TICK_PX,
  );
  for (const step of steps) {
    for (let y = -9000; y < now; y += step) {
      offer(y);
    }
  }
  powersOfTen([5, 2, 3, 4, 6, 7, 8, 9]).forEach(offer);
  return kept.sort((a, b) => a.year - b.year);
}

/** The marks; on a linear axis only those between two pixels. */
export function ticks(
  axis: Axis,
  scale: number,
  [left, right]: [number, number] = [0, Infinity],
): Tick[] {
  if (axis.log) {
    return logTicks(axis, scale);
  }
  const step = tickStep(scale, yearAt(axis, left, scale));
  const last = Math.min(axis.to, yearAt(axis, right, scale));
  const marks: Tick[] = [];
  for (
    let year = Math.ceil(yearAt(axis, left, scale) / step) * step;
    year <= last;
    year += step
  ) {
    marks.push({ year, label: formatYear(year), at: axis.position(year) });
  }
  return marks;
}
