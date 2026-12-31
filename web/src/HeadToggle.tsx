import { Chevron } from "./Icons";
import { messages } from "./lib/messages";
import { panelStore } from "./panel-store";

/** Hides all above the timeline, except a thin bar with the years on the screen. */
export function HeadToggle({ small }: { small: boolean }) {
  const m = messages().app;
  const name = small ? m.showHeader : m.hideHeader;
  return (
    <button
      type="button"
      className="quiet head-toggle"
      aria-expanded={!small}
      aria-label={name}
      title={name}
      onClick={() => {
        panelStore.getState().toggleHead();
      }}
    >
      <Chevron to={small ? "down" : "up"} />
    </button>
  );
}
