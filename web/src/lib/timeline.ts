import type { Note, Relation } from "./api";
import { plainText, titleOf } from "./text";
import {
  axisSize,
  bucketStep,
  inPeriod,
  marksOf,
  px,
  yearOf,
  yearWidth,
  type Axis,
  type Period,
  type Span,
} from "./axis";
import { isCard } from "./filter";
import type { NamedPeriod } from "./periods";

const ROW_GAP_PX = 6;
const THIN_COUNT = 2;
/** Before this year, Period tags say only "Prehistory". */
export const HISTORY_START = -4000;
const MAX_SCALE = 40;
const MAX_LOG_SCALE = 8000;
/** Notes nearer than this become one dot, where a year is too narrow for bars. */
const DOT_PX = 26;
const MIN_PERIOD_PX = 24;
const MAX_PERIOD_PX = 20_000;

const maxScale = (axis: Axis) => (axis.log ? MAX_LOG_SCALE : MAX_SCALE);
const minYearWidth = (axis: Axis) => (axis.log ? 1 : 0.2);

/** A question or cloze about a note. */
export interface Card {
  guid: string;
  id: string;
  title: string;
}

export interface TimelineItem extends Span {
  guid: string;
  id: string;
  type: "person" | "event";
  name: string;
  dates: string;
  text: string;
  picture: string;
  cards: Card[];
}

export interface Link {
  guid: string;
  important: boolean;
  /** The only direction there is; null when both notes have the relation. */
  oneWay: "out" | "in" | null;
}

export interface Timeline {
  items: TimelineItem[];
  undated: Note[];
  /** Also from notes without a place, to the notes that have one. */
  links: Map<string, Link[]>;
  /** The questions about each note, also about periods. */
  cards: Map<string, Card[]>;
}

export interface Rows {
  rows: Map<string, number>;
  count: number;
}

/** Notes too near to each other to show one by one. */
export interface Dot {
  items: TimelineItem[];
  at: number;
}

export interface Bucket {
  year: number;
  /** The first year after the bucket. */
  to: number;
  count: number;
  thin: boolean;
  start: number;
  end: number;
}

function buildLinks(
  relations: Relation[],
  placed: Set<string>,
): Map<string, Link[]> {
  const kept = new Map(
    relations
      .filter(
        (r) => r.source_guid !== r.target_guid && placed.has(r.target_guid),
      )
      .map((r) => [JSON.stringify([r.source_guid, r.target_guid]), r]),
  );
  const links = new Map<string, Link[]>();
  const add = (from: string, link: Link) => {
    links.set(from, [...(links.get(from) ?? []), link]);
  };
  for (const r of kept.values()) {
    if (!placed.has(r.source_guid)) {
      add(r.source_guid, {
        guid: r.target_guid,
        important: r.important,
        oneWay: null,
      });
      continue;
    }
    const back = kept.get(JSON.stringify([r.target_guid, r.source_guid]));
    add(r.source_guid, {
      guid: r.target_guid,
      important: r.important || back?.important === true,
      oneWay: back ? null : "out",
    });
    if (!back) {
      add(r.target_guid, {
        guid: r.source_guid,
        important: r.important,
        oneWay: "in",
      });
    }
  }
  return links;
}

function cardsByNote(
  notes: Note[],
  relations: Relation[],
): Map<string, Card[]> {
  const cards = new Map(
    notes
      .filter((n) => isCard(n.type))
      .map((n) => [n.guid, { guid: n.guid, id: n.id, title: titleOf(n) }]),
  );
  const found = new Map<string, Card[]>();
  for (const r of relations) {
    const card = cards.get(r.source_guid);
    if (card) {
      found.set(r.target_guid, [...(found.get(r.target_guid) ?? []), card]);
    }
  }
  return found;
}

function datesOf(n: Note): string {
  if (n.date_start === "") {
    return `${n.type === "person" ? "died" : "until"} ${n.date_end}`;
  }
  return n.date_end === "" ? n.date_start : `${n.date_start}–${n.date_end}`;
}

export function buildTimeline(notes: Note[], relations: Relation[]): Timeline {
  const undated: Note[] = [];
  const dated: { n: Note; start: number; end: number | null }[] = [];
  for (const n of notes) {
    if (n.type !== "person" && n.type !== "event") {
      continue;
    }
    const start = yearOf(n.date_start);
    const end = yearOf(n.date_end);
    if (start !== null) {
      dated.push({ n, start, end });
    } else if (end !== null) {
      dated.push({ n, start: end, end: null });
    } else {
      undated.push(n);
    }
  }
  dated.sort((a, b) => a.start - b.start || a.n.name.localeCompare(b.n.name));
  const cards = cardsByNote(notes, relations);
  const items = dated.map(({ n, start, end }) => ({
    guid: n.guid,
    id: n.id,
    type: n.type === "event" ? ("event" as const) : ("person" as const),
    name: plainText(n.name),
    dates: datesOf(n),
    text: plainText(n.type === "event" ? n.summary : n.known_for),
    picture: n.picture,
    cards: cards.get(n.guid) ?? [],
    start,
    end,
  }));
  return {
    items,
    undated,
    links: buildLinks(
      relations,
      new Set(
        [...items, ...notes.filter((n) => n.type === "period")].map(
          (i) => i.guid,
        ),
      ),
    ),
    cards,
  };
}

/** Where time is compressed, crowded notes become dots. */
export function clusterItems(
  items: TimelineItem[],
  axis: Axis,
  scale: number,
  kept: string | null,
): { dots: Dot[]; bars: TimelineItem[] } {
  const groups: Dot[] = [];
  const bars: TimelineItem[] = [];
  for (const item of items) {
    const group = groups.at(-1);
    if (
      item.guid === kept ||
      yearWidth(axis, item.start, scale) >= minYearWidth(axis)
    ) {
      bars.push(item);
    } else if (
      group &&
      (axis.position(item.start) - group.at) * scale < DOT_PX
    ) {
      group.items.push(item);
    } else {
      groups.push({ items: [item], at: axis.position(item.start) });
    }
  }
  const alone = groups.flatMap((g) => (g.items.length === 1 ? g.items : []));
  return {
    dots: groups.filter((g) => g.items.length > 1),
    bars: [...alone, ...bars].sort((a, b) => a.start - b.start),
  };
}

/** Periods wider than a hairline; before history, long ones tell where we are. */
export function visiblePeriods(
  periods: NamedPeriod[],
  axis: Axis,
  scale: number,
  deep = false,
): NamedPeriod[] {
  return periods.filter((p) => {
    const width = (axis.position(p.to) - axis.position(p.from)) * scale;
    const whole = axis.log ? width : (p.to - p.from) * scale;
    return width >= MIN_PERIOD_PX && (deep || whole <= MAX_PERIOD_PX);
  });
}

/** The scale at or below `scale` that rows are packed for, so they rarely move. */
export function layoutScale(scale: number): number {
  return 2 ** (Math.floor(2 * Math.log2(scale)) / 2);
}

export function packRows<T extends Span & { guid: string }>(
  items: T[],
  axis: Axis,
  scale: number,
  minWidth: (item: T) => number,
): Rows {
  const ends: number[] = [];
  const rows = new Map<string, number>();
  for (const item of items) {
    const start = px(axis.position(item.start), scale);
    const end = px(axis.position(item.end ?? item.start), scale);
    let row = ends.findIndex((e) => e <= start);
    if (row === -1) {
      row = ends.length;
    }
    ends[row] = Math.max(end, start + minWidth(item)) + ROW_GAP_PX;
    rows.set(item.guid, row);
  }
  return { rows, count: ends.length };
}

export function density(
  items: TimelineItem[],
  axis: Axis,
  scale: number,
): Bucket[] {
  const bucket = (year: number, to: number, count: number, thin: boolean) => ({
    year,
    to,
    count,
    thin,
    start: axis.position(year),
    end: axis.position(to),
  });
  if (axis.log) {
    const marks = marksOf(axis, scale);
    return marks.slice(0, -1).map((year, i) => {
      const to = marks[i + 1] ?? year;
      const inside = items.filter((n) => inPeriod(n, { from: year, to }));
      return bucket(year, to, inside.length, false);
    });
  }
  const step = bucketStep(scale);
  const counts = new Map<number, number>();
  for (const { start, end } of items.filter((i) => i.start < axis.to)) {
    const last = Math.floor(Math.min(end ?? start, axis.to) / step);
    const first = Math.floor(Math.max(start, axis.from) / step);
    for (let n = first; n <= last; n++) {
      counts.set(n, (counts.get(n) ?? 0) + 1);
    }
  }
  return [...counts]
    .sort(([a], [b]) => a - b)
    .map(([n, count]) =>
      bucket(n * step, (n + 1) * step, count, count <= THIN_COUNT),
    );
}

/** The years of the notes without prehistory, whose empty time takes all room. */
export function notesRange(items: TimelineItem[]): Period | null {
  const recorded = items.filter((i) => i.start >= HISTORY_START);
  const shown = recorded.length > 0 ? recorded : items;
  const first = shown[0];
  return first
    ? {
        from: Math.floor(first.start),
        to: Math.floor(Math.max(...shown.map((i) => i.end ?? i.start))) + 1,
      }
    : null;
}

export function fitScale(axis: Axis, width: number): number {
  return (width - axisSize(axis, 0)) / axis.length;
}

/** The scale at which these years fill most of the width. */
export function rangeScale(axis: Axis, range: Period, width: number): number {
  const length = axis.position(range.to) - axis.position(range.from);
  return Math.min((width * 0.9) / length, maxScale(axis));
}

export function clampScale(axis: Axis, scale: number, min: number): number {
  return Math.min(Math.max(scale, min), maxScale(axis));
}

export function neighborItem(
  items: TimelineItem[],
  rows: Map<string, number>,
  current: string | null,
  key: string,
): string | null {
  const at = items.findIndex((i) => i.guid === current);
  const item = items[at];
  switch (key) {
    case "Home":
      return items[0]?.guid ?? null;
    case "End":
      return items.at(-1)?.guid ?? null;
    case "ArrowRight":
      return items[at + 1]?.guid ?? null;
    case "ArrowLeft":
      return items[at - 1]?.guid ?? null;
    case "ArrowUp":
    case "ArrowDown": {
      if (!item) {
        return items[0]?.guid ?? null;
      }
      const row = (rows.get(item.guid) ?? 0) + (key === "ArrowDown" ? 1 : -1);
      const distance = (i: TimelineItem) => Math.abs(i.start - item.start);
      return (
        items
          .filter((i) => rows.get(i.guid) === row)
          .sort((a, b) => distance(a) - distance(b))[0]?.guid ?? null
      );
    }
    default:
      return null;
  }
}
