import type { Note, Relation } from "./api";
import { shorten } from "./editor";

const DATE = /(c\. )?([1-9]\d{0,2}(?:,\d{3})+|[1-9]\d*)( BCE)?/;
const FIRST_YEAR = 1600;
const PX_PER_YEAR = 8;
const MIN_WIDTH = 150;
const GAP = 12;
const LANE_HEIGHT = 72;
const EARLY_X = -MIN_WIDTH - 60;

export interface TimelineItem {
  guid: string;
  id: string;
  type: Note["type"];
  name: string;
  dates: string;
  knownFor: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface TimelineEdge {
  id: string;
  source: string;
  target: string;
  inAnki: boolean;
}

export interface Timeline {
  items: TimelineItem[];
  edges: TimelineEdge[];
  width: number;
  height: number;
  skipped: number;
}

export function yearOf(raw: string): number | null {
  const m = DATE.exec(raw);
  if (m?.[0] !== raw) {
    return null;
  }
  const year = Number((m[2] ?? "").replaceAll(",", ""));
  return m[3] ? -year : year;
}

function xOf(year: number): number {
  return year < FIRST_YEAR ? EARLY_X : (year - FIRST_YEAR) * PX_PER_YEAR;
}

export function buildTimeline(notes: Note[], relations: Relation[]): Timeline {
  const candidates = notes.filter(
    (n) => n.type === "person" || n.type === "event",
  );
  const dated = candidates
    .flatMap((n) => {
      const start = yearOf(n.date_start);
      return start === null ? [] : [{ n, start, end: yearOf(n.date_end) }];
    })
    .sort((a, b) => a.start - b.start);

  const laneEnds: number[] = [];
  const items: TimelineItem[] = dated.map(({ n, start, end }) => {
    const x = xOf(start);
    const width = Math.max(MIN_WIDTH, end === null ? 0 : xOf(end) - x);
    let lane = laneEnds.findIndex((e) => e <= x);
    if (lane === -1) {
      lane = laneEnds.length;
    }
    laneEnds[lane] = x + width + GAP;
    return {
      guid: n.guid,
      id: n.id,
      type: n.type,
      name: shorten(n.name, 40),
      dates: end === null ? n.date_start : `${n.date_start}–${n.date_end}`,
      knownFor: shorten(n.known_for, 60),
      x,
      y: lane * LANE_HEIGHT,
      width,
      height: LANE_HEIGHT - GAP,
    };
  });

  const placed = new Set(items.map((i) => i.guid));
  const edges = relations
    .filter(
      (r) =>
        r.source_guid !== r.target_guid &&
        placed.has(r.source_guid) &&
        placed.has(r.target_guid),
    )
    .map((r) => ({
      id: `${r.source_guid}>${r.target_guid}`,
      source: r.source_guid,
      target: r.target_guid,
      inAnki: r.in_anki,
    }));

  return {
    items,
    edges,
    width: Math.max(0, ...items.map((i) => i.x + i.width)),
    height: laneEnds.length * LANE_HEIGHT,
    skipped: candidates.length - items.length,
  };
}
