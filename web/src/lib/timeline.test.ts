import { describe, expect, it } from "vitest";
import { makeNote, makeRelation } from "../../test/notes";
import { axisSize, buildAxis, buildLogAxis, inPeriod, px } from "./axis";
import { namedPeriods } from "./periods";
import {
  buildTimeline,
  clusterItems,
  density,
  fitScale,
  layoutScale,
  neighborItem,
  packRows,
  onAxis,
  periodScale,
  visiblePeriods,
  type TimelineItem,
} from "./timeline";

const label = () => 100;

function extent(item: TimelineItem, scale: number): [number, number] {
  const start = px(item.from, scale);
  return [start, Math.max(px(item.to, scale), start + label())];
}

function overlaps(items: TimelineItem[], rows: Map<string, number>, k: number) {
  return items.some((a, i) =>
    items.slice(i + 1).some((b) => {
      const [aStart, aEnd] = extent(a, k);
      const [bStart, bEnd] = extent(b, k);
      return (
        rows.get(a.guid) === rows.get(b.guid) && aStart < bEnd && bStart < aEnd
      );
    }),
  );
}

describe("buildTimeline", () => {
  it("places dated persons and events by start year and counts the rest", () => {
    const t = buildTimeline(
      [
        makeNote("late", { date_start: "1900" }),
        makeNote("early", { type: "event", date_start: "1800" }),
        makeNote("undated", { date_start: "" }),
        makeNote("question", { type: "qa" }),
      ],
      [],
    );
    expect(t.items.map((i) => i.guid)).toEqual(["early", "late"]);
    expect(t.undated.map((n) => n.guid)).toEqual(["undated"]);
  });

  it("shows known for of a person and the summary of an event", () => {
    const t = buildTimeline(
      [
        makeNote("p", { known_for: "a deed", date_end: "1850" }),
        makeNote("e", { type: "event", summary: "a battle" }),
      ],
      [],
    );
    const text = Object.fromEntries(t.items.map((i) => [i.guid, i.text]));
    expect(text).toEqual({ p: "a deed", e: "a battle" });
    expect(t.items.find((i) => i.guid === "p")?.dates).toBe("1800–1850");
  });

  it("shows names and texts without HTML", () => {
    const t = buildTimeline(
      [makeNote("a", { name: "The <i>Test</i>", known_for: "<b>x</b> & y" })],
      [],
    );
    expect(t.items[0]?.name).toBe("The Test");
    expect(t.items[0]?.text).toBe("x & y");
  });

  it("links related items once and gives a one-way link its direction", () => {
    const t = buildTimeline(
      [
        makeNote("a"),
        makeNote("b"),
        makeNote("c"),
        makeNote("d", { date_start: "" }),
      ],
      [
        makeRelation("a", "b", { important: true }),
        makeRelation("b", "a"),
        makeRelation("c", "a"),
        makeRelation("a", "d"),
        makeRelation("a", "a"),
      ],
    );
    expect(t.links.get("a")).toEqual([
      { guid: "b", important: true, oneWay: null },
      { guid: "c", important: false, oneWay: "in" },
    ]);
    expect(t.links.get("c")).toEqual([
      { guid: "a", important: false, oneWay: "out" },
    ]);
    expect(t.links.get("d")).toBeUndefined();
  });
});

describe("cards on the timeline", () => {
  const t = buildTimeline(
    [
      makeNote("e", { type: "event" }),
      makeNote("other"),
      makeNote("q", { type: "qa", name: "", question: "Why?", date_start: "" }),
      makeNote("alone", { type: "cloze", name: "", text: "x", date_start: "" }),
    ],
    [makeRelation("q", "e", { important: true }), makeRelation("e", "other")],
  );
  const item = (guid: string) => t.items.find((i) => i.guid === guid);

  it("belong to the notes they are about and have no place of their own", () => {
    expect(t.items.map((i) => i.guid)).toEqual(["e", "other"]);
    expect(item("e")?.cards.map((c) => c.guid)).toEqual(["q"]);
    expect(item("other")?.cards).toEqual([]);
  });

  it("know their notes, but are no relation of these notes", () => {
    expect(t.links.get("q")).toEqual([
      { guid: "e", important: true, oneWay: null },
    ]);
    expect(t.links.get("e")?.map((l) => l.guid)).toEqual(["other"]);
  });
});

describe("packRows", () => {
  const { items } = buildTimeline(
    Array.from({ length: 60 }, (_, i) =>
      makeNote(`n${String(i)}`, {
        date_start: String(1700 + ((i * 37) % 200)),
        date_end: String(1700 + ((i * 37) % 200) + ((i * 13) % 70)),
      }),
    ),
    [],
  );

  it("never lets two items of a row overlap, up to the next layout scale", () => {
    const scale = 2;
    const { rows } = packRows(items, scale, label);
    for (const k of [scale, scale * 1.2, scale * 1.41]) {
      expect(overlaps(items, rows, k)).toBe(false);
    }
  });

  it("needs fewer rows when there is more room", () => {
    const far = packRows(items, 1, label).count;
    const near = packRows(items, 20, label).count;
    expect(near).toBeLessThan(far);
  });

  it("uses a layout scale that is not above the real scale", () => {
    for (const k of [0.3, 1, 1.4, 1.42, 3.9, 30]) {
      expect(layoutScale(k)).toBeLessThanOrEqual(k * 1.0001);
      expect(layoutScale(k) * 1.4143).toBeGreaterThan(k);
    }
  });
});

describe("density", () => {
  it("counts an exact date at the end of a period", () => {
    const t = buildTimeline(
      [
        makeNote("a", { date_end: "1849" }),
        makeNote("e", { type: "event", date_start: "30 December 1824" }),
      ],
      [],
    );
    expect(density(t.items, t.axis).map((b) => b.count)).toEqual([2, 1]);
  });

  it("counts the notes of each period and marks thin periods", () => {
    const t = buildTimeline(
      [
        makeNote("a", { date_end: "1849" }),
        makeNote("b", { date_start: "1810", date_end: "1820" }),
        makeNote("c", { date_start: "1812", date_end: "1820" }),
      ],
      [],
    );
    const buckets = density(t.items, t.axis);
    expect(buckets.map((b) => [b.year, b.count, b.thin])).toEqual([
      [1800, 3, false],
      [1825, 1, true],
    ]);
  });
});

describe("fitScale", () => {
  it("shows the whole axis in the given width", () => {
    const t = buildTimeline(
      [
        makeNote("a", { date_end: "1900" }),
        makeNote("b", { date_start: "50" }),
      ],
      [],
    );
    const last = t.items.at(-1);
    const scale = fitScale(t.axis, 1000);
    expect(last && px(last.to, scale)).toBeLessThanOrEqual(1000);
    expect(last && px(last.to, scale)).toBeGreaterThan(700);
  });
});

describe("a selected period", () => {
  const t = buildTimeline(
    [
      makeNote("a", { date_start: "1800", date_end: "1900" }),
      makeNote("b", { date_start: "1850", date_end: "" }),
      makeNote("c", { date_start: "1700", date_end: "1750" }),
    ],
    [],
  );

  it("has every note that was there for a part of it", () => {
    const inside = (from: number, to: number) =>
      t.items.filter((i) => inPeriod(i, { from, to })).map((i) => i.guid);
    expect(inside(1825, 1850)).toEqual(["a"]);
    expect(inside(1850, 1851)).toEqual(["a", "b"]);
    expect(inside(1750, 1800)).toEqual(["c"]);
  });

  it("fits into the width", () => {
    const scale = periodScale(t.axis, { from: 1800, to: 1850 }, 1000);
    const at = (year: number) => px(t.axis.position(year), scale);
    expect(at(1850) - at(1800)).toBeCloseTo(900);
  });
});

describe("neighborItem", () => {
  const { items } = buildTimeline(
    [
      makeNote("a", { date_end: "1810" }),
      makeNote("b", { date_start: "1850", date_end: "1860" }),
      makeNote("c", { date_start: "1852", date_end: "1870" }),
    ],
    [],
  );
  const rows = new Map([
    ["a", 0],
    ["b", 0],
    ["c", 1],
  ]);

  it.each([
    ["a", "ArrowRight", "b"],
    ["b", "ArrowLeft", "a"],
    ["b", "ArrowDown", "c"],
    ["c", "ArrowUp", "b"],
    ["a", "ArrowLeft", null],
    ["c", "ArrowDown", null],
    ["a", "x", null],
    [null, "ArrowRight", "a"],
    ["b", "Home", "a"],
    ["a", "End", "c"],
  ])("from %s with %s", (from, key, to) => {
    expect(neighborItem(items, rows, from, key)).toBe(to);
  });
});

describe("the timeline on a logarithmic axis", () => {
  const axis = buildLogAxis(-4_567_000_000, 2027);
  const t = onAxis(
    buildTimeline(
      [
        makeNote("lucy", { date_start: "c. 3,200,000 BCE", date_end: "" }),
        makeNote("a", { date_start: "1701", date_end: "1750" }),
        makeNote("b", { date_start: "1702", date_end: "1760" }),
        makeNote("c", { date_start: "1703", date_end: "1770" }),
      ],
      [],
    ),
    axis,
  );
  const names = (scale: number, kept: string | null = null) => {
    const { dots, bars } = clusterItems(t.items, axis, scale, kept);
    return {
      dots: dots.map((d) => d.items.map((i) => i.guid)),
      bars: bars.map((i) => i.guid),
    };
  };

  it("makes one dot of notes that are too near to each other", () => {
    expect(names(130)).toEqual({ dots: [["a", "b", "c"]], bars: ["lucy"] });
    expect(names(8000)).toEqual({ dots: [], bars: ["lucy", "a", "b", "c"] });
  });

  it("keeps the selected note out of the dot", () => {
    expect(names(130, "b")).toEqual({
      dots: [["a", "c"]],
      bars: ["lucy", "b"],
    });
  });

  it("makes no dots on the linear axis", () => {
    const linear = buildTimeline(
      ["1701", "1702", "1703"].map((y) => makeNote(y, { date_start: y })),
      [],
    );
    expect(
      clusterItems(linear.items, linear.axis, 0.2, null).dots,
    ).toHaveLength(0);
  });

  it("fits all time and counts the notes between the marks", () => {
    const scale = fitScale(axis, 1200);
    expect(axisSize(axis, scale)).toBeCloseTo(1200);
    const buckets = density(t.items, axis, scale);
    expect(buckets[0]?.year).toBe(-4_567_000_000);
    expect(buckets.some((b) => b.count === 3)).toBe(true);
    expect(buckets.some((b) => b.thin)).toBe(false);
  });
});

describe("visiblePeriods", () => {
  const raw = (name: string, start: string, end: string) => ({
    name,
    start,
    end,
    region: "UH::Region::Global",
    description: "",
    source: "",
  });
  const periods = namedPeriods(
    [
      raw("Hadean", "c. 4,567,000,000 BCE", "c. 4,031,000,000 BCE"),
      raw("Holocene", "c. 9700 BCE", ""),
      raw("Edo period", "1603", "1868"),
    ],
    2026,
  );
  const names = (axis: ReturnType<typeof buildAxis>, scale: number) =>
    visiblePeriods(periods, axis, scale).map((p) => p.name);

  it("leaves out what is far longer than the screen or too short to see", () => {
    const linear = buildAxis(
      [-500, 400, 1200].map((start) => ({ start, end: start + 800 })),
    );
    expect(names(linear, 5)).toEqual(["Edo period"]);
    expect(names(linear, 0.5)).toEqual(["Holocene", "Edo period"]);
    const log = buildLogAxis(-4_567_000_000, 2027);
    expect(names(log, 100)).toEqual(["Holocene", "Edo period"]);
    expect(names(log, 500)).toEqual(["Hadean", "Holocene", "Edo period"]);
  });
});
