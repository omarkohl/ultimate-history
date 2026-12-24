import { describe, expect, it } from "vitest";
import { makeNote } from "../../test/notes";
import { NO_FILTER, type NoteFilter } from "./filter";
import { namedPeriods } from "./periods";
import { suggest } from "./suggest";
import { tagGroups } from "./tags";

const groups = tagGroups([
  makeNote("a", { tags: ["UH::Region::Asia", "UH::Theme::War"] }),
]);
const periods = namedPeriods(
  [
    makeNote("era", {
      type: "period",
      name: "Test Era",
      date_start: "1700",
      date_end: "1900",
      tags: ["UH::Region::Asia"],
    }),
  ],
  2020,
);
const labels = (text: string, filter: NoteFilter = NO_FILTER) =>
  suggest(text, filter, groups, periods).map((s) => `${s.group}: ${s.label}`);

describe("suggest", () => {
  it("offers every kind of filter for a text", () => {
    expect(labels("eve")).toEqual(["Type: Events"]);
    expect(labels("1789-1815")).toEqual(["Time: 1789–1815"]);
    expect(labels("asia")).toEqual(["Region: Asia"]);
    expect(labels("era")).toEqual(["Time: Test Era (1700–1900)"]);
    expect(labels("  ")).toEqual([]);
  });

  it("replaces the text by the filter and keeps the other filters", () => {
    const filter = { ...NO_FILTER, text: "asia", types: ["event" as const] };
    expect(suggest("asia", filter, groups, periods)[0]?.apply(filter)).toEqual({
      ...filter,
      text: "",
      tags: ["UH::Region::Asia"],
    });
  });

  it("does not offer what is selected already", () => {
    expect(
      labels("asia", { ...NO_FILTER, tags: ["UH::Region::Asia"] }),
    ).toEqual([]);
    expect(labels("event", { ...NO_FILTER, types: ["event"] })).toEqual([]);
    const period = { from: 1848, to: 1849 };
    expect(labels("1848", { ...NO_FILTER, period })).toEqual([]);
  });
});
