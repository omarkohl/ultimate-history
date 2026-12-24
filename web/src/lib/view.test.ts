import { describe, expect, it } from "vitest";
import { isViewFiltered, NO_VIEW_FILTER } from "./view";

describe("isViewFiltered", () => {
  it.each([
    [{}, false],
    [{ text: "  " }, false],
    [{ text: "a" }, true],
    [{ tags: ["UH::Region::Asia"] }, true],
    [{ period: { from: 1800, to: 1825 } }, true],
    [{ gap: "no-relations" as const }, true],
  ])("%j hides notes: %j", (change, filtered) => {
    expect(isViewFiltered({ ...NO_VIEW_FILTER, ...change })).toBe(filtered);
  });
});
