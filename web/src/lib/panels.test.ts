import { describe, expect, it } from "vitest";
import { createPanelStore, PANELS } from "./panels";

function memory(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => {
      data.set(k, v);
    },
  };
}

describe("panels", () => {
  it("starts with the default widths", () => {
    const { list, graph } = createPanelStore(memory()).getState();
    expect(list).toBe(PANELS.list.initial);
    expect(graph).toBe(PANELS.graph.initial);
  });

  it("keeps a width inside its limits and across reloads", () => {
    const storage = memory();
    const store = createPanelStore(storage);
    store.getState().resize("graph", 500.4);
    expect(store.getState().graph).toBe(500);
    store.getState().resize("graph", 1);
    expect(store.getState().graph).toBe(PANELS.graph.min);
    store.getState().resize("graph", 99999);
    expect(createPanelStore(storage).getState().graph).toBe(PANELS.graph.max);
  });

  it("goes back to the default", () => {
    const store = createPanelStore(memory());
    store.getState().resize("list", 500);
    store.getState().reset("list");
    expect(store.getState().list).toBe(PANELS.list.initial);
  });

  it("ignores broken or blocked storage", () => {
    for (const bad of ["{", "null", '{"graph":"x"}']) {
      const store = createPanelStore(memory({ "uh-panels": bad }));
      expect(store.getState().graph).toBe(PANELS.graph.initial);
    }
    const blocked = createPanelStore({
      getItem: () => {
        throw new Error("blocked");
      },
      setItem: () => {
        throw new Error("blocked");
      },
    });
    blocked.getState().resize("graph", 500);
    expect(blocked.getState().graph).toBe(500);
  });
});
