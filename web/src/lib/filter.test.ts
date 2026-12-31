import { describe, expect, it } from "vitest";
import { makeNote, makeRelation } from "../../test/notes";
import type { Note } from "./api";
import {
  countTypes,
  filterContext,
  filterNotes,
  isFiltered,
  NO_FILTER,
  toggled,
  type NoteFilter,
} from "./filter";

const notes = [
  makeNote("a", {
    name: "Napoleon",
    date_start: "1769",
    date_end: "1821",
    tags: ["UH::Region::Europe::France"],
  }),
  makeNote("b", {
    type: "event",
    name: "Battle of Waterloo",
    date_start: "18 June 1815",
    tags: ["UH::Region::Europe", "UH::Period::19th"],
  }),
  makeNote("c", {
    type: "qa",
    name: "",
    question: "Who won Waterloo?",
    answer: "Allies",
    date_start: "",
  }),
  makeNote("d", {
    name: "Wellington",
    date_start: "",
    date_end: "1852",
    tags: ["UH::Region::Europe::UK"],
  }),
  makeNote("e", { type: "cloze", name: "", text: "x", date_start: "" }),
  makeNote("p", {
    type: "period",
    name: "Era that goes on",
    date_start: "1950",
    date_end: "",
  }),
];
const THIS_YEAR = 2026;
const context = filterContext(notes, [makeRelation("c", "b")], THIS_YEAR);

const ids = (ns: Note[]) => ns.map((n) => n.guid);
const found = (filter: Partial<NoteFilter>) =>
  ids(filterNotes(notes, { ...NO_FILTER, ...filter }, context));

describe("filterNotes", () => {
  it("keeps the order of the snapshot and takes any of the types", () => {
    expect(found({})).toEqual(["a", "b", "c", "d", "e", "p"]);
    expect(found({ types: ["person"] })).toEqual(["a", "d"]);
    expect(found({ types: ["qa", "event"] })).toEqual(["b", "c"]);
  });

  it("matches all words of the text in any text field, ignoring case", () => {
    expect(found({ text: "waterloo" })).toEqual(["b", "c"]);
    expect(found({ text: "WON waterloo" })).toEqual(["c"]);
  });

  it("searches only name, question and text, like the server", () => {
    expect(found({ text: "allies" })).toEqual([]);
  });

  it("matches a tag and its child tags", () => {
    expect(found({ tags: ["UH::Region::Europe"] })).toEqual(["a", "b", "d"]);
    expect(found({ tags: ["UH::Region::Europe::France"] })).toEqual(["a"]);
    expect(found({ tags: ["UH::Region::Eur"] })).toEqual([]);
  });

  it("takes any tag of one category, but every category", () => {
    const uk = "UH::Region::Europe::UK";
    expect(found({ tags: ["UH::Region::Europe::France", uk] })).toEqual([
      "a",
      "d",
    ]);
    expect(found({ tags: ["UH::Region::Europe", "UH::Period::19th"] })).toEqual(
      ["b"],
    );
    expect(found({ tags: [uk, "UH::Period::19th"] })).toEqual([]);
  });

  it("gives a question the time of the notes it is about", () => {
    expect(found({ period: { from: 1815, to: 1816 } })).toEqual([
      "a",
      "b",
      "c",
    ]);
    expect(found({ period: { from: 1822, to: 1900 } })).toEqual(["d"]);
  });

  it("takes a period without an end as one that goes on", () => {
    expect(found({ period: { from: 2000, to: 2001 } })).toEqual(["p"]);
  });

  it("finds a living person and the questions about them after the birth", () => {
    const some = [
      makeNote("living", { date_start: "1956" }),
      makeNote("lucy", { date_start: "c. 3,200,000 BCE" }),
      makeNote("event", { type: "event", date_start: "1956" }),
      makeNote("q", { type: "qa", name: "", question: "Q", date_start: "" }),
    ];
    const about = filterContext(some, [makeRelation("q", "living")], THIS_YEAR);
    const inside = (from: number, to: number) =>
      ids(filterNotes(some, { ...NO_FILTER, period: { from, to } }, about));
    expect(inside(2000, 2001)).toEqual(["living", "q"]);
    expect(inside(THIS_YEAR, THIS_YEAR + 1)).toEqual(["living", "q"]);
    expect(inside(1950, 1956)).toEqual([]);
  });

  it("finds notes with one kind of data gap", () => {
    expect(found({ gap: "no-relations" })).toEqual(["a", "d", "e", "p"]);
  });

  it("combines all criteria", () => {
    expect(
      found({
        types: ["person"],
        tags: ["UH::Region::Europe"],
        text: "well",
        period: { from: 1850, to: 1860 },
      }),
    ).toEqual(["d"]);
  });
});

describe("countTypes", () => {
  it("counts each type as if no type was selected", () => {
    const filter = { ...NO_FILTER, text: "waterloo", types: ["qa" as const] };
    expect(countTypes(notes, filter, context)).toEqual({
      person: 0,
      event: 1,
      qa: 1,
      cloze: 0,
      period: 0,
    });
  });
});

describe("isFiltered", () => {
  it.each([
    [{}, false],
    [{ text: "  " }, false],
    [{ text: "a" }, true],
    [{ types: ["qa" as const] }, true],
    [{ tags: ["UH::Region::Asia"] }, true],
    [{ period: { from: 1800, to: 1825 } }, true],
    [{ gap: "no-relations" as const }, true],
  ])("%j hides notes: %j", (change, filtered) => {
    expect(isFiltered({ ...NO_FILTER, ...change })).toBe(filtered);
  });
});

describe("toggled", () => {
  it("adds and removes a value", () => {
    expect(toggled(["a"], "b")).toEqual(["a", "b"]);
    expect(toggled(["a", "b"], "a")).toEqual(["b"]);
  });
});
