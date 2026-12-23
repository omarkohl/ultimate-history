import { describe, expect, it } from "vitest";
import type { Note, Relation } from "./api";
import {
  addNotice,
  canHaveReverse,
  choiceProblem,
  relationGroups,
  reverseOf,
  targetChoices,
  targetLabel,
  targetOptions,
  withOutcome,
} from "./relations";

function note(guid: string, over: Partial<Note> = {}): Note {
  return {
    id: `id-${guid}`,
    guid,
    type: "person",
    name: guid.toUpperCase(),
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
    version: "v1",
    ...over,
  };
}

function rel(source: string, target: string, over: Partial<Relation> = {}) {
  return {
    source_id: `id-${source}`,
    source_guid: source,
    source_title: source,
    target_id: `id-${target}`,
    target_guid: target,
    target_title: target,
    description: "",
    important: false,
    one_way: false,
    ...over,
  };
}

const byGuid = (notes: Note[]) => new Map(notes.map((n) => [n.guid, n]));

describe("relationGroups", () => {
  const notes = [
    note("s", { type: "qa", name: "", question: "Q?" }),
    note("p1"),
    note("p2"),
    note("e1", { type: "event" }),
    note("e2", { type: "event" }),
  ];

  it("splits outgoing by flag and counts slots per target type", () => {
    const groups = relationGroups(
      [
        rel("s", "p1", { important: true }),
        rel("s", "e1", { important: true }),
        rel("s", "p2"),
        rel("p2", "s"),
      ],
      byGuid(notes),
      "s",
    );

    expect(groups.important.map((r) => r.target_guid)).toEqual(["p1", "e1"]);
    expect(groups.other.map((r) => r.target_guid)).toEqual(["p2"]);
    expect(groups.incoming.map((r) => r.source_guid)).toEqual(["p2"]);
    expect(groups.heading).toBe("Important (1/5 persons, 1/5 events)");
  });

  it("hints at free slots only when candidates could fill them", () => {
    const some = relationGroups(
      [rel("s", "p1", { important: true }), rel("s", "p2")],
      byGuid(notes),
      "s",
    );
    expect(some.hint).toBe("9 free stars, 1 candidate");

    const none = relationGroups(
      [rel("s", "p1", { important: true })],
      byGuid(notes),
      "s",
    );
    expect(none.hint).toBeNull();
  });

  it("does not count a candidate whose type has no free slot", () => {
    const people = Array.from({ length: 6 }, (_, i) => note(`q${String(i)}`));
    const relations = [
      ...people.slice(0, 5).map((p) => rel("s", p.guid, { important: true })),
      rel("s", "q5"),
      rel("s", "e1"),
    ];
    const groups = relationGroups(
      relations,
      byGuid([...notes, ...people]),
      "s",
    );
    expect(groups.hint).toBe("5 free stars, 1 candidate");
  });
});

describe("targetOptions", () => {
  it("offers persons and events except the note and its targets", () => {
    const notes = [
      note("a"),
      note("b", { date_start: "1815", date_end: "1852" }),
      note("c", { type: "event" }),
      note("d", { type: "qa", name: "", question: "Q" }),
      note("e"),
    ];
    const options = targetOptions(notes, "a", [rel("a", "e")]);
    expect(options.map((n) => n.guid)).toEqual(["b", "c"]);
    expect(targetLabel(notes[1] as Note)).toBe("B (1815-1852)");
    expect(targetLabel(notes[0] as Note)).toBe("A");
  });
});

describe("targetChoices", () => {
  it("adds the type only when two labels are equal", () => {
    const choices = targetChoices([
      note("a", { name: "Rome" }),
      note("b", { name: "Rome", type: "event" }),
      note("c", { name: "Ada" }),
    ]);
    expect(choices.map((c) => c.label)).toEqual([
      "Rome [person]",
      "Rome [event]",
      "Ada",
    ]);
  });
});

describe("reverseOf", () => {
  it("finds the opposite direction", () => {
    const back = rel("b", "a", { description: "r" });
    expect(reverseOf([rel("a", "b"), back], "a", "b")).toBe(back);
    expect(reverseOf([rel("a", "b")], "a", "b")).toBeUndefined();
  });
});

describe("choiceProblem", () => {
  const notes = [
    note("a"),
    note("b", { date_start: "1815" }),
    note("c"),
    note("q", { type: "qa", name: "", question: "Q" }),
  ];
  const out = [rel("a", "c")];

  it("asks to choose from the list when nothing matches", () => {
    expect(choiceProblem("B", notes, "a", out)).toMatch(
      /choose .* from the list/i,
    );
    expect(choiceProblem("", notes, "a", out)).toMatch(
      /choose .* from the list/i,
    );
  });

  it("says when the target is already related", () => {
    expect(choiceProblem("C", notes, "a", out)).toBe('"C" is already related');
  });

  it("refuses the note itself", () => {
    expect(choiceProblem("A", notes, "a", out)).toBe(
      "A note cannot relate to itself",
    );
  });
});

describe("addNotice", () => {
  it("tells when the new relation is not important", () => {
    expect(addNotice([rel("a", "b", { important: true })], "b")).toBeNull();
    expect(addNotice([rel("a", "b")], "b")).toMatch(/Other.*no free star/);
    expect(addNotice([], "b")).toBeNull();
  });
});

describe("canHaveReverse", () => {
  it("is true for persons and events only", () => {
    expect(canHaveReverse("person")).toBe(true);
    expect(canHaveReverse("event")).toBe(true);
    expect(canHaveReverse("qa")).toBe(false);
    expect(canHaveReverse("cloze")).toBe(false);
  });
});

describe("withOutcome", () => {
  const fail = {
    ok: false as const,
    errors: [{ op: 0, field: "", code: "x", message: "m" }],
  };

  it("keeps errors of other operations when one succeeds or fails", () => {
    const one = withOutcome({}, "row-1", fail);
    const two = withOutcome(one, "row-2", fail);
    expect(Object.keys(two)).toEqual(["row-1", "row-2"]);
    const ok = withOutcome(two, "row-1", { ok: true, result: {} as never });
    expect(Object.keys(ok)).toEqual(["row-2"]);
  });
});
