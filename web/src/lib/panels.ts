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

interface PanelState extends Record<Panel, number> {
  resize: (panel: Panel, width: number) => void;
  reset: (panel: Panel) => void;
}

function clamp(panel: Panel, width: number): number {
  const { min, max } = PANELS[panel];
  return Math.round(Math.min(Math.max(width, min), max));
}

function read(storage: Pick<Storage, "getItem">): Record<Panel, number> {
  let saved: Partial<Record<Panel, unknown>> = {};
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
  return { list: width("list"), graph: width("graph") };
}

export function createPanelStore(
  storage: Pick<Storage, "getItem" | "setItem">,
): StoreApi<PanelState> {
  return createStore<PanelState>((set, get) => {
    const resize = (panel: Panel, width: number) => {
      set({ [panel]: clamp(panel, width) });
      const { list, graph } = get();
      try {
        storage.setItem(KEY, JSON.stringify({ list, graph }));
      } catch {
        // A blocked storage only loses the width at the next visit.
      }
    };
    return {
      ...read(storage),
      resize,
      reset: (panel) => {
        resize(panel, PANELS[panel].initial);
      },
    };
  });
}
