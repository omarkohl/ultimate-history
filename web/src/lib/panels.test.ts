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

  it("keeps a panel closed across reloads, with its width", () => {
    const storage = memory();
    const store = createPanelStore(storage);
    expect(store.getState().closed).toEqual([]);
    store.getState().resize("list", 500);
    store.getState().toggle("list");
    expect(createPanelStore(storage).getState().closed).toEqual(["list"]);
    store.getState().toggle("graph");
    store.getState().toggle("list");
    const later = createPanelStore(storage).getState();
    expect(later.closed).toEqual(["graph"]);
    expect(later.list).toBe(500);
  });

  it("keeps the small header across reloads, apart from the panels", () => {
    const storage = memory();
    const store = createPanelStore(storage);
    expect(store.getState().smallHead).toBe(false);
    store.getState().toggle("list");
    store.getState().toggleHead();
    const later = createPanelStore(storage).getState();
    expect(later.smallHead).toBe(true);
    expect(later.closed).toEqual(["list"]);
    later.toggleHead();
    expect(createPanelStore(storage).getState().smallHead).toBe(false);
  });

  it("ignores broken or blocked storage", () => {
    for (const bad of [
      "{",
      "null",
      '{"graph":"x","closed":"list","smallHead":"x"}',
    ]) {
      const store = createPanelStore(memory({ "uh-panels": bad }));
      expect(store.getState().graph).toBe(PANELS.graph.initial);
      expect(store.getState().closed).toEqual([]);
      expect(store.getState().smallHead).toBe(false);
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
