import { describe, expect, it } from "vitest";
import { makeNote } from "../../test/notes";
import { tagGroups } from "./tags";

describe("tagGroups", () => {
  it("groups the used tags and their parents by category", () => {
    const groups = tagGroups([
      makeNote("a", {
        tags: ["UH::Region::Europe::Western", "UH::Period::19th_Century"],
      }),
      makeNote("b", { tags: ["UH::Region::Asia"] }),
    ]);
    expect(groups).toEqual([
      {
        category: "Period",
        tags: [{ tag: "UH::Period::19th_Century", label: "19th Century" }],
      },
      {
        category: "Region",
        tags: [
          { tag: "UH::Region::Asia", label: "Asia" },
          { tag: "UH::Region::Europe", label: "Europe" },
          { tag: "UH::Region::Europe::Western", label: "Europe › Western" },
        ],
      },
    ]);
  });
});
