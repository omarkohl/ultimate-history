import { expect, it } from "vitest";
import { cycleIndex } from "./focus";

it("wraps forward and backward and starts at the ends", () => {
  expect(cycleIndex(3, 2, false)).toBe(0);
  expect(cycleIndex(3, 0, true)).toBe(2);
  expect(cycleIndex(3, 0, false)).toBe(1);
  expect(cycleIndex(3, -1, false)).toBe(0);
  expect(cycleIndex(3, -1, true)).toBe(2);
});
