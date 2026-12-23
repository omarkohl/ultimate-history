import { describe, expect, it } from "vitest";
import type { Note } from "./api";
import { filterNotes, stepId } from "./list";

function note(over: Partial<Note>): Note {
  return {
    id: "n",
    guid: "g",
    type: "person",
    name: "",
    known_for: "",
    summary: "",
    date_start: "",
    date_end: "",
    picture: "",
    picture_alt: "",
    question: "",
    answer: "",
    text: "",
    notes: "",
    source_license: "",
    tags: [],
    version: "v",
    ...over,
  };
}

const notes = [
  note({ id: "a", type: "person", name: "Napoleon", tags: ["Europe::France"] }),
  note({
    id: "b",
    type: "event",
    name: "Battle of Waterloo",
    tags: ["Europe"],
  }),
  note({
    id: "c",
    type: "qa",
    question: "Who won Waterloo?",
    answer: "Allies",
  }),
  note({ id: "d", type: "person", name: "Wellington", tags: ["Europe::UK"] }),
];

const ids = (ns: Note[]) => ns.map((n) => n.id);

describe("filterNotes", () => {
  it("keeps the order of the snapshot and filters by type", () => {
    expect(ids(filterNotes(notes, { type: "person" }))).toEqual(["a", "d"]);
  });

  it("matches all words of the text in any text field, ignoring case", () => {
    expect(ids(filterNotes(notes, { text: "waterloo" }))).toEqual(["b", "c"]);
    expect(ids(filterNotes(notes, { text: "WON waterloo" }))).toEqual(["c"]);
  });

  it("searches only name, question and text, like the server", () => {
    expect(ids(filterNotes(notes, { text: "allies" }))).toEqual([]);
  });

  it("matches a tag and its child tags", () => {
    expect(ids(filterNotes(notes, { tag: "Europe" }))).toEqual(["a", "b", "d"]);
    expect(ids(filterNotes(notes, { tag: "Europe::France" }))).toEqual(["a"]);
    expect(ids(filterNotes(notes, { tag: "Eur" }))).toEqual([]);
  });

  it("combines filters", () => {
    const f = { type: "person", tag: "Europe::UK", text: "well" } as const;
    expect(ids(filterNotes(notes, f))).toEqual(["d"]);
  });
});

describe("stepId", () => {
  it("moves and clamps at the ends", () => {
    expect(stepId(notes, "a", 1)).toBe("b");
    expect(stepId(notes, "b", -1)).toBe("a");
    expect(stepId(notes, "a", -1)).toBe("a");
    expect(stepId(notes, "d", 1)).toBe("d");
  });

  it("starts at the first or last note without a current one", () => {
    expect(stepId(notes, null, 1)).toBe("a");
    expect(stepId(notes, "gone", -1)).toBe("d");
  });

  it("returns null for an empty list", () => {
    expect(stepId([], null, 1)).toBeNull();
  });
});
