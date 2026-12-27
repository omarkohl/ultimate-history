import { useStore } from "zustand";
import { Hint } from "./Hint";
import { PHONE, useMedia } from "./hooks";
import { setScaling, viewStore, type Scaling } from "./lib/view";

const RULERS: { scaling: Scaling; label: string; title: string }[] = [
  {
    scaling: "linear",
    label: "Linear",
    title: "Each year has the same width, so you can compare lengths (l)",
  },
  {
    scaling: "log",
    label: "Log",
    title:
      "All time since the formation of the Earth: each power of ten of years ago has the same width. Lengths cannot be compared by eye. (l)",
  },
];

/** On a phone only "Log", which is on or off. */
export function RulerSwitch() {
  const phone = useMedia(PHONE);
  const scaling = useStore(viewStore, (s) => s.scaling);
  return (
    <div className="ruler-switch" role="group" aria-label="Ruler">
      {!phone && <span>Ruler:</span>}
      {RULERS.slice(phone ? 1 : 0).map((r) => (
        <button
          key={r.scaling}
          type="button"
          aria-pressed={scaling === r.scaling}
          title={r.title}
          onClick={() => {
            setScaling(phone && scaling === r.scaling ? "linear" : r.scaling);
          }}
        >
          {r.label}
        </button>
      ))}
      <Hint label="About the timeline">
        <p>
          <strong>Linear:</strong> each year has the same width, so you can
          compare lengths. <strong>Log:</strong> old times are pressed together,
          as in the bar at the top, so all time fits on the screen.
        </p>
        <p>
          Click a year on the ruler to center it. Drag anywhere to move. Ctrl
          and the mouse wheel, or two fingers, change the zoom.
        </p>
        <p>?2 on a note: there are 2 questions about it.</p>
      </Hint>
    </div>
  );
}
