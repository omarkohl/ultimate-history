import { describe, expect, it } from "vitest";
import { makeNote, makeRelation } from "../../test/notes";
import { buildGraph, hoodLayout, moveSelection, neighborhood } from "./graph";

const THIS_YEAR = 2026;
const notes = [
  makeNote("A", { name: "Test Person A" }),
  makeNote("B", { name: "Test Person B", date_start: "1820" }),
  makeNote("D", { name: "Test Person D", date_start: "1700" }),
  makeNote("U", { name: "Test Person U", date_start: "" }),
  makeNote("C", { name: "Test Event C", type: "event", date_start: "1815" }),
  makeNote("Q", {
    name: "",
    type: "qa",
    question: "Test question?",
    date_start: "",
  }),
];
const relations = [
  makeRelation("A", "B", { important: true, description: "A to B" }),
  makeRelation("B", "A", { important: false, description: "B to A" }),
  makeRelation("C", "A", { important: false, description: "C to A" }),
  makeRelation("B", "D"),
  makeRelation("A", "D", { important: false }),
  makeRelation("A", "U", { important: false }),
  makeRelation("Q", "A", { important: false }),
];

describe("neighborhood", () => {
  const graph = buildGraph(notes, relations, THIS_YEAR);

  it("puts persons left, events and cards right, both by date", () => {
    const hood = neighborhood(graph, "A");
    expect(hood?.center.label).toBe("Test Person A");
    expect(hood?.left.map((n) => n.guid)).toEqual(["D", "B", "U"]);
    expect(hood?.right.map((n) => n.guid)).toEqual(["C", "Q"]);
    expect(hood?.right.map((n) => n.label)).toEqual([
      "Test Event C",
      "Test question?",
    ]);
  });

  it("gives each neighbor both descriptions and the Anki flag", () => {
    const hood = neighborhood(graph, "A");
    const b = hood?.left.find((n) => n.guid === "B");
    expect(b?.to).toBe("A to B");
    expect(b?.from).toBe("B to A");
    expect(b?.important).toBe(true);
    const c = hood?.right.find((n) => n.guid === "C");
    expect(c?.to).toBeNull();
    expect(c?.from).toBe("C to A");
    expect(c?.important).toBe(false);
  });

  it("tells which of the two cards shows the relation", () => {
    const a = neighborhood(graph, "B")?.left.find((n) => n.guid === "A");
    expect(a).toMatchObject({ important: false, importantBack: true });
  });

  it("says when a living person was born", () => {
    const living = makeNote("L", { date_start: "1956" });
    const g = buildGraph([living, ...notes], [], THIS_YEAR);
    expect(neighborhood(g, "L")?.center.dates).toBe("born 1956");
    expect(neighborhood(g, "D")?.center.dates).toBe("1700");
    expect(neighborhood(g, "C")?.center.dates).toBe("1815");
  });

  it("ignores self-relations and relations to unknown notes", () => {
    const g = buildGraph(
      [makeNote("A")],
      [makeRelation("A", "A"), makeRelation("A", "gone")],
      THIS_YEAR,
    );
    expect(neighborhood(g, "A")).toMatchObject({ left: [], right: [] });
  });

  it("labels a cloze with plain text", () => {
    const cloze = makeNote("K", {
      name: "",
      type: "cloze",
      text: "<b>Test</b> {{c1::answer::hint}} and {{c2::more}}",
    });
    expect(
      neighborhood(buildGraph([cloze], [], THIS_YEAR), "K")?.center.label,
    ).toBe("Test answer and more");
  });

  it("is null for an unknown guid", () => {
    expect(neighborhood(buildGraph([], [], THIS_YEAR), "missing")).toBeNull();
  });
});

describe("hoodLayout", () => {
  const box = { width: 400, height: 600, scrollTop: 0 };

  it("centers short columns around the center", () => {
    const l = hoodLayout(1, 3, box);
    expect(l.height).toBe(600);
    expect(l.center).toEqual({ x: 200, y: 300 });
    expect(l.left[0]?.y).toBe(300);
    expect(l.right[1]?.y).toBe(300);
    const [a, b] = l.right;
    expect((b?.y ?? 0) - (a?.y ?? 0)).toBeGreaterThanOrEqual(l.nodeHeight);
  });

  it("joins the edges of a column in one line to the center", () => {
    const l = hoodLayout(4, 1, box);
    const numbers = (path: string) =>
      (path.match(/-?[\d.]+/g) ?? []).map(Number);
    const inner = l.nodeWidth;
    for (const node of l.left) {
      const points = numbers(node.edge);
      expect(points.slice(0, 2)).toEqual([inner, node.y]);
      expect(points.at(-1)).toBe(l.center.x - l.radius);
    }
    const trunks = l.left.map(({ edge }) => /Q(\S+)/.exec(edge)?.[1]);
    expect(new Set(trunks).size).toBe(1);
    expect(numbers(l.right[0]?.edge ?? "")).toEqual([
      400 - inner,
      300,
      l.center.x + l.radius,
    ]);
  });

  it("keeps the center in view while long columns scroll", () => {
    const top = hoodLayout(40, 2, box);
    expect(top.height).toBeGreaterThan(600);
    expect(top.center.y).toBe(300);
    expect(hoodLayout(40, 2, { ...box, scrollTop: 200 }).center.y).toBe(500);
    const far = hoodLayout(40, 2, { ...box, scrollTop: 9999 });
    expect(far.center.y).toBe(top.height - 300);
  });

  it("leaves room for the edges in a narrow panel", () => {
    const l = hoodLayout(1, 1, { ...box, width: 240 });
    expect(l.nodeWidth).toBeGreaterThan(50);
    expect(l.nodeWidth).toBeLessThan(120 - l.radius);
  });
});

describe("moveSelection", () => {
  const hood = { left: ["a", "b", "c"], right: ["x", "y"] };

  it("starts in the column of the arrow, or in the other if it is empty", () => {
    expect(moveSelection(hood, null, "ArrowRight")).toBe("x");
    expect(moveSelection(hood, null, "ArrowLeft")).toBe("a");
    expect(moveSelection(hood, null, "ArrowDown")).toBe("a");
    expect(moveSelection({ left: ["a"], right: [] }, null, "ArrowRight")).toBe(
      "a",
    );
  });

  it("steps inside a column and wraps", () => {
    expect(moveSelection(hood, "a", "ArrowDown")).toBe("b");
    expect(moveSelection(hood, "c", "ArrowDown")).toBe("a");
    expect(moveSelection(hood, "x", "ArrowUp")).toBe("y");
  });

  it("changes the column at about the same height", () => {
    expect(moveSelection(hood, "a", "ArrowRight")).toBe("x");
    expect(moveSelection(hood, "c", "ArrowRight")).toBe("y");
    expect(moveSelection(hood, "y", "ArrowLeft")).toBe("c");
    expect(moveSelection(hood, "a", "ArrowLeft")).toBe("a");
  });

  it("returns null without neighbors or for other keys", () => {
    expect(
      moveSelection({ left: [], right: [] }, null, "ArrowRight"),
    ).toBeNull();
    expect(moveSelection(hood, "a", "Tab")).toBeNull();
  });
});
