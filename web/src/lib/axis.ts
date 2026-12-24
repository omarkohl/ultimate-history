const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const DATE = new RegExp(
  `^(?:c\\. )?(?:(?:(\\d{1,2}) )?(${MONTHS.join("|")}) )?([1-9]\\d{0,2}(?:,\\d{3})+|[1-9]\\d*)( BCE)?$`,
);
const BUCKET_YEARS = 25;
const MIN_BUCKET_PX = 6;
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
  const [, day = "1", month = "January", digits = "", bce] = m;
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

/** The years of one bar in the density of a linear axis. */
export const bucketStep = (scale: number) =>
  Math.max(BUCKET_YEARS, roundStep(MIN_BUCKET_PX / scale));

/** A click takes one bar of the density; a drag snaps to the marks of the axis. */
export function periodBetween(a: number, b: number, scale: number): Period {
  const bucket = bucketStep(scale);
  const step = a === b ? bucket : Math.min(tickStep(scale), bucket);
  const from = Math.floor(Math.min(a, b) / step) * step;
  return {
    from,
    to: Math.max(Math.ceil(Math.max(a, b) / step) * step, from + step),
  };
}

/** As `periodBetween`; a logarithmic axis has marks but no equal steps. */
export function marksAround(
  axis: Axis,
  scale: number,
  a: number,
  b: number,
): Period {
  if (!axis.log) {
    return periodBetween(a, b, scale);
  }
  const [first, last] = [Math.min(a, b), Math.max(a, b)];
  const marks = marksOf(axis, scale);
  return {
    from: marks.findLast((y) => y <= first) ?? first,
    to: marks.find((y) => y > last) ?? axis.to,
  };
}

/** The marks of the axis with both ends. */
export function marksOf(axis: Axis, scale: number): number[] {
  const inner = ticks(axis, scale).map((t) => t.year);
  return [...new Set([axis.from, ...inner, axis.to])];
}

export function formatPeriod({ from, to }: Period): string {
  const [first, last] = [formatYear(from), formatYear(to - 1)];
  return first === last ? first : `${first}–${last}`;
}

export function formatYear(place: number): string {
  const year = Math.floor(place);
  if (year >= 0) {
    return String(Math.max(year, 1));
  }
  const n = -year;
  return n >= 1_000_000
    ? n >= 1e9
      ? `${String(n / 1e9)}B BCE`
      : `${String(n / 1e6)}M BCE`
    : `${n >= 10_000 ? n.toLocaleString("en-US") : String(n)} BCE`;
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
