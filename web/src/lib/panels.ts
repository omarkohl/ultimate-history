import { createStore, type StoreApi } from "zustand/vanilla";

export type Panel = "list" | "graph";

export const PANELS: Record<
  Panel,
  { min: number; initial: number; max: number }
> = {
  list: { min: 200, initial: 340, max: 700 },
  graph: { min: 240, initial: 400, max: 1000 },
};

const KEY = "uh-panels";

interface Saved extends Record<Panel, number> {
  closed: Panel[];
  /** On a phone, only a thin bar stands above the timeline. */
  smallHead: boolean;
}

interface PanelState extends Saved {
  resize: (panel: Panel, width: number) => void;
  reset: (panel: Panel) => void;
  toggle: (panel: Panel) => void;
  toggleHead: () => void;
}

function clamp(panel: Panel, width: number): number {
  const { min, max } = PANELS[panel];
  return Math.round(Math.min(Math.max(width, min), max));
}

function read(storage: Pick<Storage, "getItem">): Saved {
  let saved: Partial<Record<keyof Saved, unknown>> = {};
  try {
    const parsed: unknown = JSON.parse(storage.getItem(KEY) ?? "{}");
    saved = typeof parsed === "object" && parsed !== null ? parsed : {};
  } catch {
    saved = {};
  }
  const width = (panel: Panel) => {
    const value = saved[panel];
    return typeof value === "number"
      ? clamp(panel, value)
      : PANELS[panel].initial;
  };
  const closed: unknown[] = Array.isArray(saved.closed) ? saved.closed : [];
  return {
    list: width("list"),
    graph: width("graph"),
    closed: (["list", "graph"] as const).filter((p) => closed.includes(p)),
    smallHead: saved.smallHead === true,
  };
}

export function createPanelStore(
  storage: Pick<Storage, "getItem" | "setItem">,
): StoreApi<PanelState> {
  return createStore<PanelState>((set, get) => {
    const save = (change: Partial<Saved>) => {
      set(change);
      const { list, graph, closed, smallHead } = get();
      try {
        storage.setItem(
          KEY,
          JSON.stringify({ list, graph, closed, smallHead }),
        );
      } catch {
        // A blocked storage only loses the layout at the next visit.
      }
    };
    const resize = (panel: Panel, width: number) => {
      save({ [panel]: clamp(panel, width) });
    };
    return {
      ...read(storage),
      resize,
      reset: (panel) => {
        resize(panel, PANELS[panel].initial);
      },
      toggle: (panel) => {
        const { closed } = get();
        save({
          closed: closed.includes(panel)
            ? closed.filter((p) => p !== panel)
            : [...closed, panel],
        });
      },
      toggleHead: () => {
        save({ smallHead: !get().smallHead });
      },
    };
  });
}
