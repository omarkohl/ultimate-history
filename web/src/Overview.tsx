import { useMemo, useRef, type CSSProperties, type Ref } from "react";
import { PHONE, useMedia } from "./hooks";
import { buildLogAxis, formatYear, px, yearAt, type Period } from "./lib/axis";
import { density, type TimelineItem } from "./lib/timeline";
import { messages } from "./lib/messages";

const PLACES = [
  -4e9, -1e9, -1e8, -1e7, -1e6, -100_000, -10_000, 1, 1000, 1500, 1800, 1900,
  2000,
];
/** With room for the names on a narrow strip. */
const PHONE_PLACES = [-4e9, -1e8, -1e6, 1, 1800];

/** So near to a mark, a click means the note. */
const NEAR_PX = 20;
/** A finger that taps also moves a little. */
const DRAG_PX = 8;
/** How far from an edge of the window a press takes the edge. */
const EDGE_PX = 6;
const PARTS = 120;
const DENSITY_PX = 14;

type Grip = "from" | "to" | "middle";

interface Press {
  x: number;
  grip: Grip;
  /** From the pointer to the year that it holds, along the axis. */
  offset: number;
  seen: Seen;
  moved: boolean;
}

/** The years on the screen. */
interface Seen extends Period {
  middle: number;
}

const share = (oldest: number, now: number, year: number) => {
  const axis = buildLogAxis(oldest, now);
  return `${String((100 * axis.position(year)) / axis.length)}%`;
};

/** Marks the years on the screen; without React, because each scroll does it. */
export function showView(
  el: HTMLElement,
  [oldest, now]: [number, number],
  { from, to }: Period,
) {
  el.style.setProperty("--from", share(oldest, now, from));
  el.style.setProperty("--to", share(oldest, now, to));
}

interface Props {
  oldest: number;
  now: number;
  /** The notes that the strip shows and that a click finds. */
  shown: TimelineItem[];
  view: Ref<HTMLDivElement>;
  seen: () => Seen;
  onGo: (year: number) => void;
  onResize: (years: Period, fixed: "from" | "to") => void;
}

/** All time in one strip, because the true scale would need days of scrolling. */
export function Overview({
  oldest,
  now,
  shown,
  view,
  seen,
  onGo,
  onResize,
}: Props) {
  const phone = useMedia(PHONE);
  const places = phone
    ? PHONE_PLACES.filter((y) => y !== -1e8 || messages().time.shortYears)
    : PLACES;
  const axis = useMemo(() => buildLogAxis(oldest, now), [oldest, now]);
  const parts = useMemo(() => density(shown, axis, PARTS), [shown, axis]);
  const most = Math.max(1, ...parts.map((p) => p.count));
  const at = (year: number): CSSProperties => ({
    left: share(oldest, now, year),
  });
  const frame = useRef<HTMLSpanElement>(null);
  const press = useRef<Press | null>(null);

  const alongOf = (e: React.PointerEvent) => {
    const box = e.currentTarget.getBoundingClientRect();
    return ((e.clientX - box.left) / box.width) * axis.length;
  };
  const yearOn = (along: number) =>
    Math.min(now, Math.max(oldest, yearAt(axis, px(along, 1), 1)));
  const goToPointer = (e: React.PointerEvent) => {
    const { width } = e.currentTarget.getBoundingClientRect();
    const along = alongOf(e);
    const away = (i: TimelineItem) =>
      (Math.abs(axis.position(i.start) - along) / axis.length) * width;
    const closest = shown.reduce<TimelineItem | null>(
      (best, i) => (best === null || away(i) < away(best) ? i : best),
      null,
    );
    onGo(
      closest !== null && away(closest) <= NEAR_PX
        ? closest.start
        : yearOn(along),
    );
  };
  const gripAt = (e: React.PointerEvent): Grip | null => {
    const box = frame.current?.getBoundingClientRect();
    if (!box || e.clientX < box.left - EDGE_PX) {
      return null;
    }
    if (e.clientX > box.right + EDGE_PX) {
      return null;
    }
    const inner = Math.min(EDGE_PX, box.width / 4);
    if (e.pointerType !== "touch" && e.clientX < box.left + inner) {
      return "from";
    }
    if (e.pointerType !== "touch" && e.clientX > box.right - inner) {
      return "to";
    }
    return "middle";
  };
  const drag = (e: React.PointerEvent, { grip, offset, seen: old }: Press) => {
    const year = yearOn(alongOf(e) + offset);
    if (grip === "middle") {
      onGo(year);
    } else if (grip === "from") {
      onResize({ from: Math.min(year, old.to - 1), to: old.to }, "to");
    } else {
      onResize({ from: old.from, to: Math.max(year, old.from + 1) }, "from");
    }
  };

  return (
    <div ref={view} className="tl-overview">
      <div
        className="tl-strip"
        role="group"
        aria-label={messages().time.allTime}
        onPointerDown={(e) => {
          if (e.button !== 0) {
            return;
          }
          e.currentTarget.setPointerCapture(e.pointerId);
          const grip = gripAt(e);
          const years = seen();
          press.current = {
            x: e.clientX,
            grip: grip ?? "middle",
            offset: grip === null ? 0 : axis.position(years[grip]) - alongOf(e),
            seen: years,
            moved: false,
          };
          if (grip === null) {
            goToPointer(e);
          }
        }}
        onPointerMove={(e) => {
          const p = press.current;
          if (!p) {
            e.currentTarget.dataset.grip = gripAt(e) ?? "";
            return;
          }
          if (p.moved || Math.abs(e.clientX - p.x) > DRAG_PX) {
            p.moved = true;
            drag(e, p);
          }
        }}
        onPointerUp={(e) => {
          if (press.current?.moved === false) {
            goToPointer(e);
          }
          press.current = null;
        }}
        onPointerCancel={() => {
          press.current = null;
        }}
      >
        {parts.map((p) => (
          <i
            key={p.share}
            style={{
              left: `${String(100 * p.share)}%`,
              width: `calc(${String(100 / PARTS)}% - 1px)`,
              height: 3 + (DENSITY_PX - 3) * Math.sqrt(p.count / most),
            }}
          />
        ))}
        <span ref={frame} className="tl-frame" />
        {places.map((year) => (
          <span key={year} className="tl-place" style={at(year)}>
            {formatYear(year)}
          </span>
        ))}
      </div>
    </div>
  );
}
