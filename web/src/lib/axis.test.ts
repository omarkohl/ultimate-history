import { describe, expect, it } from "vitest";
import {
  axisSize,
  buildLinearAxis,
  buildLogAxis,
  formatPeriod,
  formatYear,
  hasRoom,
  marksAround,
  periodBetween,
  px,
  ticks,
  yearAt,
  yearOf,
} from "./axis";

const at = (
  axis: ReturnType<typeof buildLogAxis>,
  year: number,
  scale: number,
) => px(axis.position(year), scale);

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

describe("the linear axis", () => {
  const FIRST = -4_567_000_000;

  it("gives every year the same width, also in empty time", () => {
    const axis = buildLinearAxis(-10_000, 2027, 4);
    expect(at(axis, 1850, 4) - at(axis, 1800, 4)).toBe(200);
    expect(at(axis, -5000, 4) - at(axis, -5050, 4)).toBe(200);
  });

  it("reaches back to the formation of the Earth when it is zoomed out", () => {
    const axis = buildLinearAxis(FIRST, 2027, 1e-6);
    expect(axis.from).toBe(FIRST);
    expect(axisSize(axis, 1e-6)).toBeCloseTo(4567 + 48, 0);
  });

  it("is never too wide for a browser, so a near view ends earlier", () => {
    const axis = buildLinearAxis(FIRST, 2027, 5);
    expect(axisSize(axis, 5)).toBeLessThan(3_000_000);
    expect(axis.from).toBeLessThan(-300_000);
    expect(at(axis, FIRST, 5)).toBe(at(axis, axis.from, 5));
  });

  it("lies around any year at the same scale", () => {
    const axis = buildLinearAxis(FIRST, 2027, 5, -100_000_000);
    expect(axis.from).toBeLessThan(-100_000_000);
    expect(axis.to).toBeGreaterThan(-100_000_000);
    expect(axisSize(axis, 5)).toBeLessThan(3_000_000);
    expect(at(axis, -100_000_000, 5) - at(axis, -100_000_010, 5)).toBe(50);
    const start = buildLinearAxis(FIRST, 2027, 5, FIRST);
    expect(start.from).toBe(FIRST);
    expect(buildLinearAxis(FIRST, 2027, 5, 1900).to).toBe(2027);
  });

  it("has room for a screen, except at the ends of time", () => {
    const axis = buildLinearAxis(FIRST, 2027, 5, -100_000_000);
    const all: [number, number] = [FIRST, 2027];
    expect(hasRoom(axis, all, -100_000_000, 300)).toBe(true);
    expect(hasRoom(axis, all, axis.from + 100, 300)).toBe(false);
    expect(hasRoom(axis, all, axis.to - 100, 300)).toBe(false);
    const recent = buildLinearAxis(FIRST, 2027, 5);
    expect(hasRoom(recent, all, 2027, 300)).toBe(true);
  });

  it("gives each mark in deep time its own label", () => {
    const axis = buildLinearAxis(FIRST, 2027, 5, -1e9);
    const middle = at(axis, -1e9, 5);
    const labels = ticks(axis, 5, [middle - 500, middle + 500]).map(
      (t) => t.label,
    );
    expect(labels).toContain("1B BCE");
    expect(new Set(labels).size).toBe(labels.length);
  });
});

describe("ticks", () => {
  const axis = buildLinearAxis(1789, 1914, 1);

  it("uses round years and more of them at a larger scale", () => {
    const wide = ticks(axis, 2).map((t) => t.year);
    const close = ticks(axis, 20).map((t) => t.year);
    expect(wide).toContain(1800);
    expect(close.length).toBeGreaterThan(wide.length);
    expect(wide.every((y) => y >= 1789 && y <= 1914)).toBe(true);
  });

  it.each([1e-6, 3e-5, 0.004, 0.3, 3])("keeps the labels apart at %d", (k) => {
    const all = ticks(buildLinearAxis(-4_567_000_000, 2027, k), k, [0, 3000]);
    const xs = all.map((t) => px(t.at, k));
    const steps = xs.slice(1).map((x, i) => x - (xs[i] ?? 0));
    expect(xs.length).toBeGreaterThan(5);
    expect(Math.min(...steps)).toBeGreaterThanOrEqual(k < 0.09 ? 90 : 60);
  });

  it("only makes the marks that can be seen", () => {
    const long = buildLinearAxis(-4_567_000_000, 2027, 5);
    const seen = ticks(long, 5, [1_000_000, 1_002_000]);
    expect(seen.length).toBeLessThan(60);
    expect(seen.every((t) => px(t.at, 5) >= 1_000_000)).toBe(true);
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
  const axis = buildLinearAxis(-500, 1900, 3);

  it("is the inverse of the place of a year", () => {
    for (const year of [-500, -450, 0, 1789, 1900]) {
      expect(yearAt(axis, at(axis, year, 3), 3)).toBeCloseTo(year, 6);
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

  it("takes longer steps where a century is only a few pixels", () => {
    expect(periodBetween(-66.5e6, -66.5e6, 1e-6)).toEqual({
      from: -70e6,
      to: -60e6,
    });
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
    const linear = buildLinearAxis(1800, 1900, 5);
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
