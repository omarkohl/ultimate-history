import { useStore } from "zustand";
import { Hint } from "./Hint";
import { PHONE, useMedia } from "./hooks";
import { setScaling, viewStore, type Scaling } from "./lib/view";
import { messages } from "./lib/messages";
import { Rich } from "./Rich";

const RULERS: Scaling[] = ["linear", "log"];

/** On a phone only "Log", which is on or off. */
export function RulerSwitch() {
  const m = messages().time;
  const phone = useMedia(PHONE);
  const scaling = useStore(viewStore, (s) => s.scaling);
  return (
    <div className="ruler-switch" role="group" aria-label={m.ruler}>
      {!phone && <span>{m.rulerLabel}</span>}
      {RULERS.slice(phone ? 1 : 0).map((r) => (
        <button
          key={r}
          type="button"
          aria-pressed={scaling === r}
          title={r === "log" ? m.logTitle : m.linearTitle}
          onClick={() => {
            setScaling(phone && scaling === r ? "linear" : r);
          }}
        >
          {m[r]}
        </button>
      ))}
      <Hint label={m.about}>
        <p>
          <Rich text={m.about1} />
        </p>
        <p>{m.about2}</p>
        <p>{m.about3}</p>
      </Hint>
    </div>
  );
}
