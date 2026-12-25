import { expect, test } from "vitest";
import { countTags } from "./tags";

test("a region counts the notes of its parts once", () => {
  const notes = [
    { tags: ["UH::Region::Europe::Western", "UH::Region::Europe::Eastern"] },
    { tags: ["UH::Region::Europe", "UH::Theme::War"] },
  ];

  expect(countTags(notes, "Region")).toEqual([
    { tag: "UH::Region::Europe", notes: 2 },
    { tag: "UH::Region::Europe::Eastern", notes: 1 },
    { tag: "UH::Region::Europe::Western", notes: 1 },
  ]);
});

test("the periods are in the order of time", () => {
  const names = [
    "2nd_Century",
    "10th_Century",
    "1st_Century_BCE",
    "4th_Millennium_BCE",
    "Prehistory",
    "5th_Century_BCE",
  ];
  const notes = names.map((n) => ({ tags: [`UH::Period::${n}`] }));

  expect(
    countTags(notes, "Period").map((t) => t.tag.replace("UH::Period::", "")),
  ).toEqual([
    "Prehistory",
    "4th_Millennium_BCE",
    "5th_Century_BCE",
    "1st_Century_BCE",
    "2nd_Century",
    "10th_Century",
  ]);
});
