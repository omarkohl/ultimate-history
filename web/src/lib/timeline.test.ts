import { afterEach, describe, expect, it } from "vitest";
import { makeNote, makeRelation } from "../../test/notes";
import { axisSize, buildLinearAxis, buildLogAxis, inPeriod, px } from "./axis";
import { languageStore } from "./language";
import {
  buildTimeline,
  clusterItems,
  density,
  fitScale,
  layoutScale,
  neighborItem,
  packRows,
  notesRange,
  rangeScale,
  visiblePeriods,
  type TimelineItem,
} from "./timeline";

const label = () => 100;

const THIS_YEAR = 2026;
const NOW = THIS_YEAR + 1;
const FIRST = -4_567_000_000;
const near = buildLinearAxis(1, NOW, 5);

function extent(item: TimelineItem, scale: number): [number, number] {
  const start = px(near.position(item.start), scale);
  const end = px(near.position(item.end ?? item.start), scale);
  return [start, Math.max(end, start + label())];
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
      THIS_YEAR,
    );
    expect(t.items.map((i) => i.guid)).toEqual(["early", "late"]);
    expect(t.undated.map((n) => n.guid)).toEqual(["undated"]);
  });

  it("puts a note with only an end date at its end", () => {
    const t = buildTimeline(
      [makeNote("p", { date_start: "", date_end: "71 BCE" })],
      [],
      THIS_YEAR,
    );
    expect(t.undated).toEqual([]);
    expect(t.items[0]).toMatchObject({
      start: -71,
      end: null,
      dates: "died 71 BCE",
    });
  });

  it("shows known for of a person and the summary of an event", () => {
    const t = buildTimeline(
      [
        makeNote("p", { known_for: "a deed", date_end: "1850" }),
        makeNote("e", { type: "event", summary: "a battle" }),
      ],
      [],
      THIS_YEAR,
    );
    const text = Object.fromEntries(t.items.map((i) => [i.guid, i.text]));
    expect(text).toEqual({ p: "a deed", e: "a battle" });
    expect(t.items.find((i) => i.guid === "p")?.dates).toBe("1800–1850");
  });

  it("shows names and texts without HTML", () => {
    const t = buildTimeline(
      [makeNote("a", { name: "The <i>Test</i>", known_for: "<b>x</b> & y" })],
      [],
      THIS_YEAR,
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
      THIS_YEAR,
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

describe("a note with only a start date", () => {
  const build = () =>
    buildTimeline(
      [
        makeNote("living", { date_start: "31 August 1956" }),
        makeNote("newborn", { date_start: "June 2026" }),
        makeNote("lucy", { date_start: "c. 3,200,000 BCE" }),
        makeNote("too old", { date_start: "1906" }),
        makeNote("event", { type: "event", date_start: "1956" }),
      ],
      [],
      THIS_YEAR,
    ).items;
  const only = (guid: string) => build().filter((i) => i.guid === guid);

  afterEach(() => {
    languageStore.setState({ ui: "en" });
  });

  it("goes on to the end of this year only for a living person", () => {
    const ends = Object.fromEntries(build().map((i) => [i.guid, i.end]));
    expect(ends).toEqual({
      living: NOW,
      newborn: NOW,
      lucy: null,
      "too old": null,
      event: null,
    });
  });

  it("is in a later time span only for a living person", () => {
    const inside = (from: number, to: number) =>
      build()
        .filter((i) => inPeriod(i, { from, to }))
        .map((i) => i.guid);
    expect(inside(2000, 2001)).toEqual(["living"]);
    expect(inside(1950, 1956)).toEqual([]);
  });

  it.each([
    ["en", "born 31 August 1956"],
    ["de", "geboren 31. August 1956"],
    ["es", "nació: 31 de agosto de 1956"],
    ["pt", "nascimento: 31 de agosto de 1956"],
  ] as const)("says in %s that a living person was born", (ui, dates) => {
    languageStore.setState({ ui });
    expect(only("living")[0]?.dates).toBe(dates);
  });

  it("shows the bare date of a fossil and an event", () => {
    expect(only("lucy")[0]?.dates).toBe("c. 3,200,000 BCE");
    expect(only("event")[0]?.dates).toBe("1956");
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
    THIS_YEAR,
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
    THIS_YEAR,
  );

  it("never lets two items of a row overlap, up to the next layout scale", () => {
    const scale = 2;
    const { rows } = packRows(items, near, scale, label);
    for (const k of [scale, scale * 1.2, scale * 1.41]) {
      expect(overlaps(items, rows, k)).toBe(false);
    }
  });

  it("needs fewer rows when there is more room", () => {
    const count = (scale: number) => packRows(items, near, scale, label).count;
    expect(count(20)).toBeLessThan(count(1));
  });

  it("uses a layout scale that is not above the real scale", () => {
    for (const k of [0.3, 1, 1.4, 1.42, 3.9, 30]) {
      expect(layoutScale(k)).toBeLessThanOrEqual(k * 1.0001);
      expect(layoutScale(k) * 1.4143).toBeGreaterThan(k);
    }
  });
});

describe("density", () => {
  const axis = buildLogAxis(-4_567_000_000, 2027);
  const from = (...dates: string[]) =>
    buildTimeline(
      dates.map((date_start, i) => makeNote(String(i), { date_start })),
      [],
      THIS_YEAR,
    ).items;

  it("counts the notes that start in each part of the axis", () => {
    const items = from("3,200,000 BCE", "1800", "1801", "1802");
    const parts = density(items, axis, 10);
    expect(parts.map((p) => p.count)).toEqual([1, 3]);
    expect(parts[0]?.share).toBeCloseTo(0.3);
    expect(parts[1]?.share).toBeCloseTo(0.8);
  });

  it("puts a note at the end of the axis in the last part", () => {
    expect(density(from("2027"), axis, 10)).toEqual([{ share: 0.9, count: 1 }]);
  });
});

describe("fitting", () => {
  const { items } = buildTimeline(
    [
      makeNote("lucy", { date_start: "3,200,000 BCE" }),
      makeNote("a", { date_start: "500 BCE", date_end: "400 BCE" }),
      makeNote("b", { date_start: "1900", date_end: "1950" }),
    ],
    [],
    THIS_YEAR,
  );

  it("shows all time in the given width", () => {
    const axis = buildLinearAxis(FIRST, NOW, 0);
    const scale = fitScale(axis, 1000);
    expect(axisSize(axis, scale)).toBeCloseTo(1000);
  });

  it("takes the recorded history of the notes, not the empty time before", () => {
    expect(notesRange(items)).toEqual({ from: -500, to: 1951 });
  });

  it("takes prehistory when there is nothing else", () => {
    expect(notesRange(items.slice(0, 1))).toMatchObject({ from: -3_200_000 });
    expect(notesRange([])).toBeNull();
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
    THIS_YEAR,
  );

  it("has every note that was there for a part of it", () => {
    const inside = (from: number, to: number) =>
      t.items.filter((i) => inPeriod(i, { from, to })).map((i) => i.guid);
    expect(inside(1825, 1850)).toEqual(["a"]);
    expect(inside(1850, 1851)).toEqual(["a", "b"]);
    expect(inside(1750, 1800)).toEqual(["c"]);
  });

  it("fits into the width", () => {
    const scale = rangeScale(near, { from: 1800, to: 1850 }, 1000);
    const at = (year: number) => px(near.position(year), scale);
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
    THIS_YEAR,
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
  const axis = buildLogAxis(FIRST, NOW);
  const t = buildTimeline(
    [
      makeNote("lucy", { date_start: "c. 3,200,000 BCE", date_end: "" }),
      makeNote("a", { date_start: "1701", date_end: "1750" }),
      makeNote("b", { date_start: "1702", date_end: "1760" }),
      makeNote("c", { date_start: "1703", date_end: "1770" }),
    ],
    [],
    THIS_YEAR,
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

  it("makes dots on the linear axis only from far away", () => {
    const linear = buildTimeline(
      ["1701", "1702", "1703"].map((y) => makeNote(y, { date_start: y })),
      [],
      THIS_YEAR,
    );
    const dots = (scale: number) =>
      clusterItems(linear.items, near, scale, null).dots;
    expect(dots(0.2)).toHaveLength(0);
    expect(dots(0.01)).toHaveLength(1);
  });

  it("fits all time", () => {
    const scale = fitScale(axis, 1200);
    expect(axisSize(axis, scale)).toBeCloseTo(1200);
  });
});

describe("visiblePeriods", () => {
  const span = (name: string, from: number, to: number) => ({
    name,
    from,
    to,
    guid: name,
    id: name,
    region: "",
    summary: "",
  });
  const periods = [
    span("Hadean", FIRST, -4_031_000_000),
    span("Mesozoic", -251_902_000, -66_000_000),
    span("Holocene", -9700, NOW),
    span("Edo period", 1603, 1869),
  ];
  const names = (axis: ReturnType<typeof buildLogAxis>, scale: number) =>
    visiblePeriods(periods, axis, scale).map((p) => p.name);
  const linear = (scale: number) =>
    names(buildLinearAxis(FIRST, NOW, scale), scale);

  it("shows the oldest periods on the linear axis, zoomed out", () => {
    expect(linear(1e-6)).toEqual(["Hadean", "Mesozoic"]);
  });

  it("leaves out what is far longer than the screen or too short to see", () => {
    expect(linear(5)).toEqual(["Edo period"]);
    expect(linear(0.5)).toEqual(["Holocene", "Edo period"]);
    const log = buildLogAxis(FIRST, NOW);
    expect(names(log, 100)).toEqual(["Mesozoic", "Holocene", "Edo period"]);
  });
});
