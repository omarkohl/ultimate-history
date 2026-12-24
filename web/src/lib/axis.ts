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
/** The width of a bar in the density of the axis. */
export const BUCKET_YEARS = 25;
const EMPTY_YEARS = 150;
const EMPTY_PX = 84;
const EDGE_PX = 24;
const LONG_SPAN = 1000;
const MIN_TICK_PX = 60;
const STEPS = [1, 2, 5, 10, 25, 50, 100, 200, 500];

/** A place on the axis: `u` years that zoom, plus `c` pixels that do not. */
export interface Pos {
  u: number;
  c: number;
}

interface Segment {
  from: number;
  to: number;
  at: Pos;
}

export interface Axis {
  segments: Segment[];
  position: (year: number) => Pos;
}

export interface Tick {
  year: number;
  label: string;
  at: Pos;
}

export interface EmptyPeriod {
  from: number;
  to: number;
  start: Pos;
  end: Pos;
}

/** The place of a date on the axis; an exact date is inside its year. */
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

export function px(at: Pos, scale: number): number {
  return at.u * scale + at.c;
}

function endOf(s: Segment): Pos {
  return { u: s.at.u + s.to - s.from, c: s.at.c };
}

/** Periods without notes longer than 150 years get a fixed, small width. */
export function buildAxis(spans: Span[]): Axis {
  const parts = spans
    .flatMap(({ start, end }) => {
      const last = end ?? start;
      return last - start > LONG_SPAN
        ? [
            [start, start],
            [last, last],
          ]
        : [[start, last]];
    })
    .sort(([a = 0], [b = 0]) => a - b);
  const segments: Segment[] = [];
  for (const [from = 0, to = 0] of parts) {
    const last = segments.at(-1);
    if (last && from - last.to <= EMPTY_YEARS) {
      last.to = Math.max(last.to, to);
    } else {
      segments.push({ from, to, at: { u: 0, c: 0 } });
    }
  }
  let u = 0;
  segments.forEach((s, i) => {
    s.at = { u, c: EDGE_PX + i * EMPTY_PX };
    u += s.to - s.from;
  });

  const position = (year: number): Pos => {
    const i = segments.findLastIndex((s) => s.from <= year);
    const s = segments[i];
    if (!s) {
      return segments[0]?.at ?? { u: 0, c: 0 };
    }
    const next = segments[i + 1];
    if (year <= s.to || !next) {
      return { u: s.at.u + Math.min(year, s.to) - s.from, c: s.at.c };
    }
    const part = (year - s.to) / (next.from - s.to);
    return { u: next.at.u, c: s.at.c + part * EMPTY_PX };
  };
  return { segments, position };
}

export function axisSize(axis: Axis, scale: number): number {
  const last = axis.segments.at(-1);
  return last ? px(endOf(last), scale) + EDGE_PX : 0;
}

/** The place at a pixel, so a zoom can keep it under the pointer. */
export function anchorAt(axis: Axis, x: number, scale: number): Pos {
  const s = axis.segments.findLast((q) => px(q.at, scale) <= x);
  if (!s) {
    return { u: 0, c: x };
  }
  const end = endOf(s);
  return x <= px(end, scale)
    ? { u: (x - s.at.c) / scale, c: s.at.c }
    : { u: end.u, c: x - end.u * scale };
}

/** The inverse of `position`: the year at a pixel. */
export function yearAt(axis: Axis, x: number, scale: number): number {
  const i = axis.segments.findLastIndex((q) => px(q.at, scale) <= x);
  const s = axis.segments[Math.max(i, 0)];
  if (!s || i === -1) {
    return s?.from ?? 0;
  }
  const year = s.from + (x - px(s.at, scale)) / scale;
  const next = axis.segments[i + 1];
  if (year <= s.to || !next) {
    return Math.min(year, s.to);
  }
  const part = (x - px(endOf(s), scale)) / EMPTY_PX;
  return s.to + part * (next.from - s.to);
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

/** A click takes one bar of the density; a drag snaps to the marks of the axis. */
export function periodBetween(a: number, b: number, scale: number): Period {
  const step = a === b ? BUCKET_YEARS : Math.min(tickStep(scale), BUCKET_YEARS);
  const from = Math.floor(Math.min(a, b) / step) * step;
  return {
    from,
    to: Math.max(Math.ceil(Math.max(a, b) / step) * step, from + step),
  };
}

export function formatPeriod({ from, to }: Period): string {
  const [first, last] = [formatYear(from), formatYear(to - 1)];
  return first === last ? first : `${first}–${last}`;
}

export function emptyPeriods(axis: Axis): EmptyPeriod[] {
  return axis.segments.slice(1).flatMap((next, i) => {
    const s = axis.segments[i];
    return s
      ? [{ from: s.to, to: next.from, start: endOf(s), end: next.at }]
      : [];
  });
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

function tickStep(scale: number): number {
  return STEPS.find((s) => s * scale >= MIN_TICK_PX) ?? 1000;
}

export function ticks(axis: Axis, scale: number): Tick[] {
  const step = tickStep(scale);
  return axis.segments.flatMap((s) => {
    const years: number[] = [];
    for (let y = Math.ceil(s.from / step) * step; y <= s.to; y += step) {
      years.push(y);
    }
    if (years.length === 0) {
      years.push(s.from);
    }
    return years.map((year) => ({
      year,
      label: formatYear(year),
      at: axis.position(year),
    }));
  });
}
