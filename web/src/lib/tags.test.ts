import { describe, expect, it } from "vitest";
import { makeNote } from "../../test/notes";
import { findTags, tagGroups } from "./tags";

describe("tagGroups", () => {
  it("groups the used tags and their parents, but not the periods: the time filter has them", () => {
    const groups = tagGroups([
      makeNote("a", {
        tags: ["UH::Region::Europe::Western", "UH::Period::19th_Century"],
      }),
      makeNote("b", { tags: ["UH::Region::Asia"] }),
    ]);
    expect(groups).toEqual([
      {
        category: "Region",
        tags: [
          { tag: "UH::Region::Asia", label: "Asia", count: 1 },
          { tag: "UH::Region::Europe", label: "Europe", count: 1 },
          {
            tag: "UH::Region::Europe::Western",
            label: "Europe › Western",
            count: 1,
          },
        ],
      },
    ]);
  });
});

describe("findTags", () => {
  const groups = tagGroups([
    makeNote("a", {
      tags: ["UH::Theme::War", "UH::Region::Americas::North"],
    }),
    makeNote("b", { tags: ["UH::Region::Americas::South"] }),
  ]);

  it("finds tags by words of the name or the category", () => {
    const names = (q: string) => findTags(groups, q).map((t) => t.label);
    expect(names("theme wa")).toEqual(["War"]);
    expect(names("north amer")).toEqual(["Americas › North"]);
    expect(names("region")).toHaveLength(3);
    expect(names("xyz")).toEqual([]);
  });

  it("counts the notes, with those of child tags", () => {
    expect(findTags(groups, "americas").map((t) => t.count)).toEqual([2, 1, 1]);
  });
});
