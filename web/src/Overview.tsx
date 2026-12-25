import { useRef, type CSSProperties, type Ref } from "react";
import { PHONE, useMedia } from "./hooks";
import { buildLogAxis, formatYear, type Period } from "./lib/axis";
import type { TimelineItem } from "./lib/timeline";

const PLACES = [
  -4e9, -1e9, -1e8, -1e7, -1e6, -100_000, -10_000, 1, 1000, 1500, 1800, 1900,
  2000,
];
/** With room for the names on a narrow strip. */
const PHONE_PLACES = [-4e9, -1e8, -1e6, -10_000, 1800];

/** So near to a mark, a click means the note. */
const NEAR_PX = 20;
/** A finger that taps also moves a little. */
const DRAG_PX = 8;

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
  items: TimelineItem[];
  /** The notes that a click finds. */
  shown: TimelineItem[];
  view: Ref<HTMLDivElement>;
  onGo: (year: number) => void;
}

/** All time in one strip, because the true scale would need days of scrolling. */
export function Overview({ oldest, now, items, shown, view, onGo }: Props) {
  const phone = useMedia(PHONE);
  const axis = buildLogAxis(oldest, now);
  const at = (year: number): CSSProperties => ({
    left: share(oldest, now, year),
  });
  const pressedAt = useRef<number | null>(null);
  const goToPointer = (e: React.PointerEvent, near: number) => {
    const box = e.currentTarget.getBoundingClientRect();
    const along = ((e.clientX - box.left) / box.width) * axis.length;
    const away = (i: TimelineItem) =>
      (Math.abs(axis.position(i.start) - along) / axis.length) * box.width;
    const closest = shown.reduce<TimelineItem | null>(
      (best, i) => (best === null || away(i) < away(best) ? i : best),
      null,
    );
    if (closest !== null && away(closest) <= near) {
      onGo(closest.start);
      return;
    }
    const ago = 10 ** (axis.length - along) * 10 - 10;
    onGo(Math.min(now, Math.max(oldest, now - ago)));
  };
  return (
    <div ref={view} className="tl-overview">
      <div
        className="tl-strip"
        role="group"
        aria-label="All time"
        title="All time since the formation of the Earth, in log scale. Click near a mark to go to the note, or drag to move the timeline below; its zoom stays the same."
        onPointerDown={(e) => {
          if (e.button === 0) {
            e.currentTarget.setPointerCapture(e.pointerId);
            pressedAt.current = e.clientX;
            goToPointer(e, NEAR_PX);
          }
        }}
        onPointerMove={(e) => {
          if (!e.currentTarget.hasPointerCapture(e.pointerId)) {
            return;
          }
          const from = pressedAt.current;
          if (from === null || Math.abs(e.clientX - from) > DRAG_PX) {
            pressedAt.current = null;
            goToPointer(e, 0);
          }
        }}
      >
        {items.map((i) => (
          <i key={i.guid} style={at(i.start)} />
        ))}
        <span className="tl-frame" />
        {(phone ? PHONE_PLACES : PLACES).map((year) => (
          <span key={year} className="tl-place" style={at(year)}>
            {formatYear(year)}
          </span>
        ))}
      </div>
      <div className="tl-lens" />
    </div>
  );
}
