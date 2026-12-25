import type { CSSProperties, Ref } from "react";
import { PHONE, useMedia } from "./hooks";
import { buildLogAxis, formatYear, type Period } from "./lib/axis";
import type { TimelineItem } from "./lib/timeline";

const PLACES = [
  -4e9, -1e9, -1e8, -1e7, -1e6, -100_000, -10_000, 1, 1000, 1500, 1800, 1900,
  2000,
];
/** With room for the names on a narrow strip. */
const PHONE_PLACES = [-4e9, -1e8, -1e6, -10_000, 1800];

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
  view: Ref<HTMLDivElement>;
  onGo: (year: number) => void;
}

/** All time in one strip, because the true scale would need days of scrolling. */
export function Overview({ oldest, now, items, view, onGo }: Props) {
  const phone = useMedia(PHONE);
  const axis = buildLogAxis(oldest, now);
  const at = (year: number): CSSProperties => ({
    left: share(oldest, now, year),
  });
  const goToPointer = (e: React.PointerEvent) => {
    const box = e.currentTarget.getBoundingClientRect();
    const along = ((e.clientX - box.left) / box.width) * axis.length;
    const ago = 10 ** (axis.length - along) * 10 - 10;
    onGo(Math.min(now, Math.max(oldest, now - ago)));
  };
  return (
    <div ref={view} className="tl-overview">
      <div
        className="tl-strip"
        role="group"
        aria-label="All time"
        title="All time since the formation of the Earth, in log scale. Click or drag to move the timeline below; its zoom stays the same."
        onPointerDown={(e) => {
          if (e.button === 0 && !(e.target as Element).closest("button")) {
            e.currentTarget.setPointerCapture(e.pointerId);
            goToPointer(e);
          }
        }}
        onPointerMove={(e) => {
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            goToPointer(e);
          }
        }}
      >
        {items.map((i) => (
          <i key={i.guid} style={at(i.start)} />
        ))}
        <span className="tl-frame" />
        {(phone ? PHONE_PLACES : PLACES).map((year) => (
          <button
            key={year}
            type="button"
            style={at(year)}
            title={`Go to ${formatYear(year)}`}
            onClick={() => {
              onGo(year);
            }}
          >
            {formatYear(year)}
          </button>
        ))}
      </div>
      <div className="tl-lens" />
    </div>
  );
}
