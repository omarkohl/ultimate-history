import { describe, expect, it } from "vitest";
import { makeNote } from "../../test/notes";
import { namedPeriods, periodLabel } from "./periods";

const era = (name: string, date_start: string, date_end: string) =>
  makeNote(name, {
    type: "period",
    name,
    date_start,
    date_end,
    summary: "a <b>test</b>",
    tags: ["UH::Theme::War", "UH::Region::Asia::West"],
  });

describe("namedPeriods", () => {
  const periods = namedPeriods(
    [
      era("Later", "c. 500", "1000"),
      era("Now", "1950", ""),
      era("Short", "3000 BCE", "2000 BCE"),
      era("Long", "3000 BCE", "500"),
      makeNote("a person", { date_start: "1900" }),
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

  it("has a short name of the region and a plain summary", () => {
    expect(periods[0]?.region).toBe("Asia › West");
    expect(periods[0]?.summary).toBe("a test");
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
