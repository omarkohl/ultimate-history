import { useStore } from "zustand";
import type { Panel } from "./lib/panels";
import { panelStore } from "./panel-store";
import { messages } from "./lib/messages";

const KEYS: Record<Panel, string> = { list: "l", graph: "h" };

interface Props {
  panel: Panel;
  /** Shown while the panel is closed, so it stays clear what is there. */
  label: string;
}

export function PanelToggle({ panel, label }: Props) {
  const closed = useStore(panelStore, (s) => s.closed.includes(panel));
  const m = messages().app;
  const names = {
    list: closed ? m.showList : m.hideList,
    graph: closed ? m.showGraph : m.hideGraph,
  };
  const name = names[panel];
  return (
    <button
      type="button"
      className={closed ? "panel-toggle is-closed" : "panel-toggle"}
      aria-expanded={!closed}
      aria-label={name}
      title={`${name} (${KEYS[panel]})`}
      onClick={() => {
        panelStore.getState().toggle(panel);
      }}
    >
      <span aria-hidden="true">
        {(panel === "list") === closed ? "»" : "«"}
      </span>
      {closed && <span>{label}</span>}
    </button>
  );
}
