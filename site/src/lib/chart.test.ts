import { expect, test } from "vitest";
import { packRows } from "./chart";

const life = (name: string, start: number | null, end: number | null) => ({
  name,
  start,
  end,
});

test("lives that overlap get different rows, a free row is used again", () => {
  const bars = packRows(
    [life("c", 1720, 1760), life("a", 1600, 1650), life("b", 1640, 1700)],
    { from: 1500, to: 1900, gap: 5 },
  );

  expect(bars.map((b) => [b.name, b.row])).toEqual([
    ["a", 0],
    ["b", 1],
    ["c", 0],
  ]);
});

test("only lives that touch the time range are shown, cut at its ends", () => {
  const bars = packRows(
    [
      life("before", 1400, 1450),
      life("cut", 1480, 1540),
      life("unknown", null, 1700),
      life("after", 1950, 1990),
    ],
    { from: 1500, to: 1900, gap: 5 },
  );

  expect(bars).toEqual([{ name: "cut", start: 1500, end: 1540, row: 0 }]);
});
