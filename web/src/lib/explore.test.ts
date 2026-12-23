import { describe, expect, it } from "vitest";
import { isExploreFiltered, NO_EXPLORE_FILTER } from "./explore";

describe("isExploreFiltered", () => {
  it.each([
    [{}, false],
    [{ text: "  " }, false],
    [{ text: "a" }, true],
    [{ tags: ["UH::Region::Asia"] }, true],
    [{ period: { from: 1800, to: 1825 } }, true],
    [{ gap: "no-relations" as const }, true],
  ])("%j hides notes: %j", (change, filtered) => {
    expect(isExploreFiltered({ ...NO_EXPLORE_FILTER, ...change })).toBe(
      filtered,
    );
  });
});
