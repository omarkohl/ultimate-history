import type { Note, Relation } from "./api";
import { plainText, titleOf } from "./text";
import {
  axisSize,
  BUCKET_YEARS,
  buildAxis,
  inPeriod,
  px,
  yearOf,
  type Axis,
  type Period,
  type Pos,
  type Span,
} from "./axis";
import { isCard } from "./filter";

const ROW_GAP_PX = 6;
const THIN_COUNT = 2;
const MAX_SCALE = 40;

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
  from: Pos;
  to: Pos;
}

export interface Link {
  guid: string;
  important: boolean;
  /** The only direction there is; null when both notes have the relation. */
  oneWay: "out" | "in" | null;
}

export interface Timeline {
  axis: Axis;
  items: TimelineItem[];
  undated: Note[];
  /** Also from notes without a place, to the notes that have one. */
  links: Map<string, Link[]>;
}

export interface Rows {
  rows: Map<string, number>;
  count: number;
}

export interface Bucket {
  year: number;
  count: number;
  thin: boolean;
  start: Pos;
  end: Pos;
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

export function buildTimeline(notes: Note[], relations: Relation[]): Timeline {
  const undated: Note[] = [];
  const dated: { n: Note; start: number; end: number | null }[] = [];
  for (const n of notes) {
    if (n.type !== "person" && n.type !== "event") {
      continue;
    }
    const start = yearOf(n.date_start);
    if (start === null) {
      undated.push(n);
    } else {
      dated.push({ n, start, end: yearOf(n.date_end) });
    }
  }
  dated.sort((a, b) => a.start - b.start || a.n.name.localeCompare(b.n.name));
  const axis = buildAxis(dated);
  const cards = cardsByNote(notes, relations);
  const items = dated.map(({ n, start, end }) => ({
    guid: n.guid,
    id: n.id,
    type: n.type === "event" ? ("event" as const) : ("person" as const),
    name: plainText(n.name),
    dates: end === null ? n.date_start : `${n.date_start}–${n.date_end}`,
    text: plainText(n.type === "event" ? n.summary : n.known_for),
    picture: n.picture,
    cards: cards.get(n.guid) ?? [],
    start,
    end,
    from: axis.position(start),
    to: axis.position(end ?? start),
  }));
  return {
    axis,
    items,
    undated,
    links: buildLinks(relations, new Set(items.map((i) => i.guid))),
  };
}

/** The scale at or below `scale` that rows are packed for, so they rarely move. */
export function layoutScale(scale: number): number {
  return 2 ** (Math.floor(2 * Math.log2(scale)) / 2);
}

export function packRows(
  items: TimelineItem[],
  scale: number,
  minWidth: (item: TimelineItem) => number,
): Rows {
  const ends: number[] = [];
  const rows = new Map<string, number>();
  for (const item of items) {
    const start = px(item.from, scale);
    let row = ends.findIndex((e) => e <= start);
    if (row === -1) {
      row = ends.length;
    }
    ends[row] =
      Math.max(px(item.to, scale), start + minWidth(item)) + ROW_GAP_PX;
    rows.set(item.guid, row);
  }
  return { rows, count: ends.length };
}

export function density(items: TimelineItem[], axis: Axis): Bucket[] {
  return axis.segments.flatMap((s) => {
    const buckets: Bucket[] = [];
    if (s.to - s.from < BUCKET_YEARS) {
      return buckets;
    }
    const first = Math.floor(s.from / BUCKET_YEARS) * BUCKET_YEARS;
    for (let year = first; year <= s.to; year += BUCKET_YEARS) {
      const next = year + BUCKET_YEARS;
      const count = items.filter((i) =>
        inPeriod(i, { from: year, to: next }),
      ).length;
      buckets.push({
        year,
        count,
        thin: count <= THIN_COUNT,
        start: axis.position(Math.max(year, s.from)),
        end: axis.position(Math.min(next, s.to)),
      });
    }
    return buckets;
  });
}

export function fitScale(axis: Axis, width: number): number {
  const fixed = axisSize(axis, 0);
  const years = axisSize(axis, 1) - fixed;
  return years === 0
    ? MAX_SCALE
    : Math.min(Math.max((width - fixed) / years, 0.2), MAX_SCALE);
}

/** The scale at which the period fills most of the width. */
export function periodScale(axis: Axis, period: Period, width: number): number {
  const from = axis.position(period.from);
  const to = axis.position(period.to);
  const years = to.u - from.u;
  return years <= 0
    ? MAX_SCALE
    : Math.min(
        Math.max((width * 0.9 - (to.c - from.c)) / years, 0.2),
        MAX_SCALE,
      );
}

export function clampScale(scale: number, min: number): number {
  return Math.min(Math.max(scale, min), MAX_SCALE);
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
