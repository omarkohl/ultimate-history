import { describe, expect, it } from "vitest";
import type { Note, Relation } from "./api";
import { buildGraph, moveSelection, neighborhood } from "./graph";

function note(guid: string, name: string, over: Partial<Note> = {}): Note {
  return {
    id: guid.toLowerCase(),
    guid,
    type: "person",
    name,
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

function rel(
  source: string,
  target: string,
  over: Partial<Relation> = {},
): Relation {
  return {
    source_id: source.toLowerCase(),
    source_title: source,
    target_id: target.toLowerCase(),
    target_title: target,
    source_guid: source,
    target_guid: target,
    description: `${source} to ${target}`,
    in_anki: false,
    ...over,
  };
}

const notes = [
  note("A", "Test Person A"),
  note("B", "Test Person B"),
  note("C", "Test Event C", { type: "event" }),
  note("D", "Test Person D"),
  note("Q", "", { type: "qa", question: "Test question?" }),
];
const relations = [
  rel("A", "B", { in_anki: true }),
  rel("B", "A"),
  rel("C", "A"),
  rel("B", "D"),
  rel("Q", "A"),
];

describe("neighborhood", () => {
  const graph = buildGraph(notes, relations);

  it("holds the center and its 1-hop neighbors in both directions", () => {
    const hood = neighborhood(graph, "A");
    expect(hood?.center.label).toBe("Test Person A");
    expect(hood?.neighbors.map((n) => n.guid)).toEqual(["C", "B", "Q"]);
    expect(hood?.neighbors.map((n) => n.label)).toEqual([
      "Test Event C",
      "Test Person B",
      "Test question?",
    ]);
  });

  it("keeps one edge per relation with its description and Anki flag", () => {
    const hood = neighborhood(graph, "A");
    const edges = hood?.edges.map((e) => [e.source, e.target, e.inAnki]);
    expect(edges).toEqual(
      expect.arrayContaining([
        ["A", "B", true],
        ["B", "A", false],
        ["C", "A", false],
      ]),
    );
    expect(hood?.edges).toHaveLength(4);
    expect(hood?.edges.find((e) => e.source === "C")?.description).toBe(
      "C to A",
    );
  });

  it("leaves out relations between neighbors", () => {
    const hood = neighborhood(graph, "B");
    expect(hood?.neighbors.map((n) => n.guid).sort()).toEqual(["A", "D"]);
    expect(hood?.edges).toHaveLength(3);
  });

  it("places neighbors away from the center and from each other", () => {
    const hood = neighborhood(graph, "A");
    const points = [hood?.center, ...(hood?.neighbors ?? [])];
    const keys = points.map((p) => `${String(p?.x)},${String(p?.y)}`);
    expect(new Set(keys).size).toBe(4);
  });

  it("ignores self-relations", () => {
    const g = buildGraph([note("A", "Test Person A")], [rel("A", "A")]);
    const hood = neighborhood(g, "A");
    expect(hood?.neighbors).toEqual([]);
    expect(hood?.edges).toEqual([]);
  });

  it("labels a cloze with plain text", () => {
    const cloze = note("K", "", {
      type: "cloze",
      text: "<b>Test</b> {{c1::answer::hint}} and {{c2::more}}",
    });
    const hood = neighborhood(buildGraph([cloze], []), "K");
    expect(hood?.center.label).toBe("Test answer and more");
  });

  it("has no neighbors for an isolated note and null for an unknown guid", () => {
    const lone = buildGraph([note("Z", "Test Person Z")], []);
    expect(neighborhood(lone, "Z")?.neighbors).toEqual([]);
    expect(neighborhood(lone, "missing")).toBeNull();
  });

  it("ignores relations to unknown notes", () => {
    const g = buildGraph([note("A", "Test Person A")], [rel("A", "gone")]);
    expect(neighborhood(g, "A")?.neighbors).toEqual([]);
  });
});

describe("moveSelection", () => {
  const guids = ["x", "y", "z"];

  it("starts at the first or last neighbor", () => {
    expect(moveSelection(guids, null, "ArrowRight")).toBe("x");
    expect(moveSelection(guids, null, "ArrowLeft")).toBe("z");
  });

  it("steps around the circle with the four arrows", () => {
    expect(moveSelection(guids, "x", "ArrowDown")).toBe("y");
    expect(moveSelection(guids, "z", "ArrowRight")).toBe("x");
    expect(moveSelection(guids, "x", "ArrowUp")).toBe("z");
    expect(moveSelection(guids, "y", "ArrowLeft")).toBe("x");
  });

  it("returns null without neighbors or for other keys", () => {
    expect(moveSelection([], null, "ArrowRight")).toBeNull();
    expect(moveSelection(guids, "x", "Tab")).toBeNull();
  });
});
