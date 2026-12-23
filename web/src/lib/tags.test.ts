import { describe, expect, it } from "vitest";
import { makeNote } from "../../test/notes";
import { findTags, tagGroups, toggleTag } from "./tags";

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
        tags: [
          { tag: "UH::Period::19th_Century", label: "19th Century", count: 1 },
        ],
      },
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

describe("the order of tags", () => {
  it("puts centuries in time order and other periods first", () => {
    const [group] = tagGroups([
      makeNote("a", {
        tags: ["19th", "1st", "2nd", "1st_Century_BCE", "Prehistory"].map(
          (t) =>
            t.length > 4 ? `UH::Period::${t}` : `UH::Period::${t}_Century`,
        ),
      }),
    ]);
    expect(group?.tags.map((t) => t.label)).toEqual([
      "Prehistory",
      "1st Century BCE",
      "1st Century",
      "2nd Century",
      "19th Century",
    ]);
  });
});

describe("findTags", () => {
  const groups = tagGroups([
    makeNote("a", {
      tags: ["UH::Period::19th_Century", "UH::Region::Americas::North"],
    }),
    makeNote("b", { tags: ["UH::Region::Americas::South"] }),
  ]);

  it("finds tags by words of the name or the category", () => {
    const names = (q: string) => findTags(groups, q).map((t) => t.label);
    expect(names("19th cen")).toEqual(["19th Century"]);
    expect(names("north amer")).toEqual(["Americas › North"]);
    expect(names("region")).toHaveLength(3);
    expect(names("xyz")).toEqual([]);
  });

  it("counts the notes, with those of child tags", () => {
    expect(findTags(groups, "americas").map((t) => t.count)).toEqual([2, 1, 1]);
  });
});

describe("toggleTag", () => {
  it("adds a tag or takes it away", () => {
    expect(toggleTag(["a"], "b")).toEqual(["a", "b"]);
    expect(toggleTag(["a", "b"], "a")).toEqual(["b"]);
  });
});
