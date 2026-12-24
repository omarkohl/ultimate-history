import { describe, expect, it } from "vitest";
import { namedPeriods, periodLabel } from "./periods";

const raw = (name: string, start: string, end: string) => ({
  name,
  start,
  end,
  region: "UH::Region::Asia::West",
  description: "a test",
  source: "https://example.org",
});

describe("namedPeriods", () => {
  const periods = namedPeriods(
    [
      raw("Later", "c. 500", "1000"),
      raw("Now", "1950", ""),
      raw("Short", "3000 BCE", "2000 BCE"),
      raw("Long", "3000 BCE", "500"),
    ],
    2020,
  );

  it("sorts by time, the longer one first, and holds the last year", () => {
    expect(periods.map((p) => [p.name, p.from, p.to])).toEqual([
      ["Long", -3000, 501],
      ["Short", -3000, -1999],
      ["Later", 500, 1001],
      ["Now", 1950, 2021],
    ]);
  });

  it("has a short name of the region", () => {
    expect(periods[0]?.region).toBe("Asia › West");
  });
});

describe("periodLabel", () => {
  it("shows the name with the years", () => {
    expect(periodLabel({ from: 500, to: 1001, name: "Later" })).toBe(
      "Later (500–1000)",
    );
    expect(periodLabel({ from: 500, to: 1001 })).toBe("500–1000");
  });
});
