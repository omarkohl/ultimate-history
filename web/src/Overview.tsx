import type { CSSProperties, Ref } from "react";
import { buildLogAxis, formatYear } from "./lib/axis";
import type { TimelineItem } from "./lib/timeline";

const PLACES = [
  -4e9, -1e9, -1e8, -1e7, -1e6, -100_000, -10_000, 1, 1000, 1500, 1800, 1900,
  2000,
];

export const share = (oldest: number, now: number, year: number) => {
  const axis = buildLogAxis(oldest, now);
  return (100 * axis.position(year)) / axis.length;
};

interface Props {
  oldest: number;
  now: number;
  items: TimelineItem[];
  /** The mark for the years on the screen; the time axis moves it. */
  frame: Ref<HTMLSpanElement>;
  onGo: (year: number) => void;
}

/** All time in one strip, because the true scale would need days of scrolling. */
export function Overview({ oldest, now, items, frame, onGo }: Props) {
  const axis = buildLogAxis(oldest, now);
  const at = (year: number): CSSProperties => ({
    left: `${String(share(oldest, now, year))}%`,
  });
  return (
    <div
      className="tl-overview"
      role="group"
      aria-label="All time"
      title="All time since the formation of the Earth, in log scale. Click to go there."
      onClick={(e) => {
        const box = e.currentTarget.getBoundingClientRect();
        const along = ((e.clientX - box.left) / box.width) * axis.length;
        const ago = 10 ** (axis.length - along) * 10 - 10;
        onGo(Math.max(oldest, now - ago));
      }}
    >
      {items.map((i) => (
        <i key={i.guid} style={at(i.start)} />
      ))}
      <span ref={frame} className="tl-frame" />
      {PLACES.map((year) => (
        <button
          key={year}
          type="button"
          style={at(year)}
          title={`Go to ${formatYear(year)}`}
          onClick={(e) => {
            e.stopPropagation();
            onGo(year);
          }}
        >
          {formatYear(year)}
        </button>
      ))}
    </div>
  );
}
