import { describe, expect, it } from "vitest";
import { makeNote, makeRelation } from "../../test/notes";
import { countGaps, findGaps } from "./gaps";

const kinds = (gaps: ReturnType<typeof findGaps>, guid: string) => [
  ...(gaps.get(guid) ?? []),
];

describe("findGaps", () => {
  it("finds notes that relate to nothing", () => {
    const gaps = findGaps(
      [makeNote("a"), makeNote("b"), makeNote("alone")],
      [makeRelation("a", "b"), makeRelation("b", "a")],
    );
    expect(kinds(gaps, "alone")).toEqual(["no-relations"]);
    expect(kinds(gaps, "a")).not.toContain("no-relations");
  });

  it("finds notes that do not relate back, but not for questions", () => {
    const gaps = findGaps(
      [makeNote("a"), makeNote("b"), makeNote("q", { type: "qa" })],
      [makeRelation("a", "b"), makeRelation("q", "a")],
    );
    expect(kinds(gaps, "b")).toEqual(["missing-reverse"]);
    expect(kinds(gaps, "a")).not.toContain("missing-reverse");
  });

  it("asks for a relation back between periods, but not from a note in it", () => {
    const gaps = findGaps(
      [makeNote("a"), makeNote("b"), makeNote("p", { type: "period" })],
      [
        makeRelation("a", "b", { important: true }),
        makeRelation("b", "a", { important: true }),
        makeRelation("p", "a", { important: true }),
      ],
    );
    expect(kinds(gaps, "a")).toEqual([]);
    const eras = ["p", "next"].map((g) => makeNote(g, { type: "period" }));
    const neighbors = findGaps(eras, [makeRelation("p", "next")]);
    expect(kinds(neighbors, "next")).toEqual(["missing-reverse"]);
  });

  it("accepts a relation that is one-way on purpose", () => {
    const gaps = findGaps(
      [makeNote("a"), makeNote("b")],
      [makeRelation("a", "b", { one_way: true })],
    );
    expect(kinds(gaps, "b")).toEqual([]);
  });

  it("finds room on the card only when a stored relation can fill it", () => {
    const targets = Array.from({ length: 6 }, (_, i) =>
      makeNote(`t${String(i)}`),
    );
    const full = targets.map((t, i) =>
      makeRelation("a", t.guid, { important: i < 5 }),
    );
    const notes = [makeNote("a"), ...targets];
    expect(kinds(findGaps(notes, full), "a")).not.toContain("free-slots");
    const free = full.map((r, i) => ({ ...r, important: i < 4 }));
    expect(kinds(findGaps(notes, free), "a")).toContain("free-slots");
  });

  it("counts the notes of each kind", () => {
    const gaps = findGaps(
      [makeNote("a"), makeNote("b"), makeNote("alone")],
      [makeRelation("a", "b", { important: true })],
    );
    expect(countGaps(gaps)).toEqual({
      "no-relations": 1,
      "missing-reverse": 1,
      "free-slots": 0,
      "missing-english": 0,
      "missing-translation": 0,
      "old-translation": 0,
    });
  });
});
