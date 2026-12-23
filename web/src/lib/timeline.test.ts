import { describe, expect, it } from "vitest";
import type { Note, Relation } from "./api";
import { buildTimeline, yearOf } from "./timeline";

function note(guid: string, over: Partial<Note> = {}): Note {
  return {
    id: guid,
    guid,
    type: "person",
    name: guid,
    known_for: "",
    summary: "",
    date_start: "1800",
    date_end: "",
    picture: "",
    picture_alt: "",
    question: "",
    answer: "",
    text: "",
    notes: "",
    source_license: "",
    tags: [],
    version: "v",
    ...over,
  };
}

function rel(source: string, target: string): Relation {
  return {
    source_id: source,
    source_guid: source,
    source_title: source,
    target_id: target,
    target_guid: target,
    target_title: target,
    description: "",
    in_anki: false,
  };
}

describe("yearOf", () => {
  it.each([
    ["1815", 1815],
    ["c. 1760", 1760],
    ["1,700,000 BCE", -1700000],
    ["44 BCE", -44],
    ["", null],
    ["soon", null],
  ])("reads %s", (raw, year) => {
    expect(yearOf(raw)).toBe(year);
  });
});

describe("buildTimeline", () => {
  it("places items by year and skips notes without a date", () => {
    const t = buildTimeline(
      [
        note("a", { date_start: "1800" }),
        note("b", { date_start: "1900" }),
        note("c", { date_start: "" }),
        note("d", { type: "qa", date_start: "1850" }),
      ],
      [],
    );
    expect(t.items.map((i) => i.guid)).toEqual(["a", "b"]);
    const [a, b] = t.items;
    expect(b?.x).toBeGreaterThan(a?.x ?? 0);
  });

  it("gives a span a width and a point the minimum width", () => {
    const t = buildTimeline(
      [
        note("span", { date_start: "1800", date_end: "1850" }),
        note("point", { date_start: "1900" }),
      ],
      [],
    );
    const span = t.items.find((i) => i.guid === "span");
    const point = t.items.find((i) => i.guid === "point");
    expect(span?.width).toBeGreaterThan(point?.width ?? 0);
  });

  it("puts overlapping items in different lanes", () => {
    const t = buildTimeline(
      [
        note("a", { date_start: "1800", date_end: "1850" }),
        note("b", { date_start: "1820", date_end: "1870" }),
        note("c", { date_start: "1900" }),
      ],
      [],
    );
    const lane = (g: string) => t.items.find((i) => i.guid === g)?.y;
    expect(lane("a")).not.toBe(lane("b"));
    expect(lane("c")).toBe(lane("a"));
  });

  it("keeps very early items at the left edge", () => {
    const t = buildTimeline(
      [
        note("old", { date_start: "1,700,000 BCE" }),
        note("new", { date_start: "1800" }),
      ],
      [],
    );
    const old = t.items.find((i) => i.guid === "old");
    expect(old?.x).toBeLessThan(0);
    expect(t.width).toBeLessThan(10000);
  });

  it("keeps only relations between placed items", () => {
    const t = buildTimeline(
      [note("a"), note("b"), note("c", { date_start: "" })],
      [rel("a", "b"), rel("a", "c"), rel("a", "a")],
    );
    expect(t.edges.map((e) => [e.source, e.target])).toEqual([["a", "b"]]);
  });
});

describe("buildTimeline edge cases", () => {
  it("ends a span that starts before the first year at its end year", () => {
    const t = buildTimeline(
      [note("a", { date_start: "1000", date_end: "1700" })],
      [],
    );
    expect(t.items[0]?.width).toBe(1010);
  });

  it("counts persons and events it cannot place", () => {
    const t = buildTimeline(
      [
        note("a"),
        note("b", { date_start: "", date_end: "1900" }),
        note("c", { type: "event", date_start: "" }),
        note("d", { type: "qa", date_start: "" }),
      ],
      [],
    );
    expect(t.skipped).toBe(2);
  });
});
