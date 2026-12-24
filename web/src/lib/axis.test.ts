import { describe, expect, it } from "vitest";
import {
  anchorAt,
  axisSize,
  buildAxis,
  buildLogAxis,
  emptyPeriods,
  formatPeriod,
  formatYear,
  marksAround,
  periodBetween,
  px,
  ticks,
  yearAt,
  yearOf,
} from "./axis";

const at = (axis: ReturnType<typeof buildAxis>, year: number, scale: number) =>
  px(axis.position(year), scale);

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

  it("places exact dates inside their year", () => {
    const june = yearOf("18 June 1815") ?? 0;
    expect(june).toBeGreaterThan(1815.4);
    expect(june).toBeLessThan(1815.5);
    expect(yearOf("c. 18 June 1815")).toBe(june);
    expect(yearOf("c. June 1815")).toBe(yearOf("June 1815"));
    expect(yearOf("January 1815")).toBe(1815);
    expect(yearOf("31 December 1815")).toBeLessThan(1816);
    const bce = yearOf("15 March 44 BCE") ?? 0;
    expect(bce).toBeGreaterThan(-44);
    expect(bce).toBeLessThan(-43);
    expect(yearOf("18 june 1815")).toBeNull();
  });
});

describe("the axis", () => {
  it("is linear inside a period with notes", () => {
    const axis = buildAxis([{ start: 1800, end: 1900 }]);
    expect(at(axis, 1850, 4) - at(axis, 1800, 4)).toBe(200);
    expect(at(axis, 1900, 4) - at(axis, 1850, 4)).toBe(200);
  });

  it("gives an empty period a fixed width at every scale", () => {
    const axis = buildAxis([
      { start: 100, end: 160 },
      { start: 1800, end: 1900 },
    ]);
    const width = (scale: number) =>
      at(axis, 1800, scale) - at(axis, 160, scale);
    expect(width(1)).toBe(width(20));
    expect(width(1)).toBeLessThan(200);
  });

  it("keeps the order of years, also inside an empty period", () => {
    const axis = buildAxis([
      { start: -1_700_000, end: null },
      { start: 100, end: 160 },
      { start: 1800, end: 1900 },
    ]);
    const xs = [-2_000_000, -1_700_000, -5000, 100, 160, 900, 1800, 1900, 2000];
    const positions = xs.map((y) => at(axis, y, 3));
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
    expect(at(axis, 900, 3)).toBeGreaterThan(at(axis, 160, 3));
    expect(at(axis, 900, 3)).toBeLessThan(at(axis, 1800, 3));
  });

  it("does not stretch the axis for a span of many thousand years", () => {
    const axis = buildAxis([
      { start: -1_700_000, end: -10_000 },
      { start: 1800, end: 1900 },
    ]);
    expect(axisSize(axis, 4)).toBeLessThan(1000);
  });

  it("names the empty periods", () => {
    const axis = buildAxis([
      { start: 100, end: 160 },
      { start: 1800, end: 1900 },
    ]);
    expect(emptyPeriods(axis).map((p) => [p.from, p.to])).toEqual([
      [160, 1800],
    ]);
  });

  it("works without notes", () => {
    const axis = buildAxis([]);
    expect(axisSize(axis, 4)).toBeGreaterThanOrEqual(0);
    expect(ticks(axis, 4)).toEqual([]);
    expect(at(axis, 1800, 4)).toBeGreaterThanOrEqual(0);
  });
});

describe("anchorAt", () => {
  it("finds the same place again after a zoom", () => {
    const axis = buildAxis([
      { start: 100, end: 160 },
      { start: 1800, end: 1900 },
    ]);
    const year = axis.position(1850);
    expect(px(anchorAt(axis, px(year, 4), 4), 9)).toBeCloseTo(px(year, 9));
    const empty = axis.position(900);
    expect(px(anchorAt(axis, px(empty, 4), 4), 9)).toBeCloseTo(px(empty, 9));
  });
});

describe("ticks", () => {
  const axis = buildAxis([{ start: 1789, end: 1914 }]);

  it("uses round years and more of them at a larger scale", () => {
    const wide = ticks(axis, 2).map((t) => t.year);
    const close = ticks(axis, 20).map((t) => t.year);
    expect(wide).toContain(1800);
    expect(close.length).toBeGreaterThan(wide.length);
    expect(wide.every((y) => y >= 1789 && y <= 1914)).toBe(true);
  });

  it("keeps the labels apart", () => {
    const xs = ticks(axis, 3).map((t) => px(t.at, 3));
    const steps = xs.slice(1).map((x, i) => x - (xs[i] ?? 0));
    expect(Math.min(...steps)).toBeGreaterThanOrEqual(60);
  });

  it("labels a single early date", () => {
    const early = buildAxis([{ start: -1_750_000, end: null }]);
    expect(ticks(early, 4).map((t) => t.label)).toEqual(["1.75M BCE"]);
  });
});

describe("formatYear", () => {
  it("shows the year of a place inside a year", () => {
    expect(formatYear(1815.46)).toBe("1815");
    expect(formatYear(-43.8)).toBe("44 BCE");
  });

  it.each([
    [1815, "1815"],
    [-44, "44 BCE"],
    [0, "1"],
    [-10_000, "10,000 BCE"],
    [-7_000_000, "7M BCE"],
  ])("writes %d", (year, label) => {
    expect(formatYear(year)).toBe(label);
  });
});

describe("yearAt", () => {
  const axis = buildAxis([
    { start: -500, end: -400 },
    { start: 1500, end: 1900 },
  ]);

  it("is the inverse of the place of a year, also between the segments", () => {
    for (const year of [-500, -450, -400, 0, 1000, 1500, 1789, 1900]) {
      expect(yearAt(axis, px(axis.position(year), 3), 3)).toBeCloseTo(year, 6);
    }
  });

  it("stays on the axis", () => {
    expect(yearAt(axis, -50, 3)).toBe(-500);
    expect(yearAt(axis, 1e6, 3)).toBe(1900);
  });
});

describe("periodBetween", () => {
  it("takes the whole bar of the density for a click", () => {
    expect(periodBetween(1812, 1812, 5)).toEqual({ from: 1800, to: 1825 });
    expect(periodBetween(-3, -3, 5)).toEqual({ from: -25, to: 0 });
  });

  it("snaps a drag to the marks, in both directions", () => {
    expect(periodBetween(1812, 1861, 5)).toEqual({ from: 1800, to: 1875 });
    expect(periodBetween(1861, 1812, 5)).toEqual({ from: 1800, to: 1875 });
    expect(periodBetween(1812.4, 1816.2, 30)).toEqual({ from: 1812, to: 1818 });
  });

  it("is named by its first and last year", () => {
    expect(formatPeriod({ from: 1800, to: 1825 })).toBe("1800–1824");
    expect(formatPeriod({ from: -25, to: 25 })).toBe("25 BCE–24");
    expect(formatPeriod({ from: 1848, to: 1849 })).toBe("1848");
  });
});

describe("the logarithmic axis", () => {
  const FIRST = -4_567_000_000;
  const axis = buildLogAxis(FIRST, 2027);

  it("gives the same room to each power of ten of years ago", () => {
    const width = (from: number, to: number) =>
      at(axis, 2027 - from, 100) - at(axis, 2027 - to, 100);
    expect(width(1e4, 1e5)).toBeCloseTo(100, 0);
    expect(width(1e8, 1e9)).toBeCloseTo(100, 0);
    expect(axisSize(axis, 100)).toBeCloseTo(at(axis, 2027, 100) + 24);
  });

  it.each([FIRST, -66e6, -3000, 1, 1789, 2026])(
    "finds the year %d again at its place",
    (year) => {
      const x = at(axis, year, 300);
      const error = Math.abs(yearAt(axis, x, 300) - year);
      expect(error / (2037 - year)).toBeLessThan(1e-6);
      expect(px(anchorAt(axis, x, 300), 300)).toBeCloseTo(x);
    },
  );

  it.each([100, 1000, 8000])("has round marks with room at scale %d", (k) => {
    const marks = ticks(axis, k);
    const places = marks.map((t) => px(t.at, k));
    const gaps = places.slice(1).map((x, i) => x - (places[i] ?? 0));
    expect(Math.min(...gaps)).toBeGreaterThanOrEqual(60);
    expect(marks.map((t) => t.label)).toContain("1B BCE");
  });

  it("snaps a period to the marks", () => {
    const marks = ticks(axis, 1000).map((t) => t.year);
    const { from, to } = marksAround(axis, 1000, 1801, 1850);
    expect(from).toBeLessThanOrEqual(1801);
    expect(to).toBeGreaterThan(1850);
    expect(marks).toEqual(expect.arrayContaining([from, to]));
    expect(marksAround(axis, 100, FIRST, FIRST).from).toBe(FIRST);
  });

  it("keeps the rule of the linear axis there", () => {
    const linear = buildAxis([{ start: 1800, end: 1900 }]);
    expect(marksAround(linear, 5, 1812, 1812)).toEqual(
      periodBetween(1812, 1812, 5),
    );
  });
});

describe("formatYear for deep time", () => {
  it("uses millions and billions", () => {
    expect(formatYear(-4_567_000_000)).toBe("4.567B BCE");
    expect(formatYear(-538_800_000)).toBe("538.8M BCE");
  });
});
