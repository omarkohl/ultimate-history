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

const THIS_YEAR = 2026;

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
    translations: {},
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
    translations: {},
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

  const view = (relations: Relation[], all = notes) => {
    const { outgoing, incoming, hint } = relationGroups(
      relations,
      byGuid(all),
      "s",
    );
    return {
      outgoing: outgoing.map((g) => [
        g.type,
        g.important,
        g.relations.map((r) => r.target_guid),
      ]),
      incoming: incoming.map((g) => [
        g.type,
        g.relations.map((r) => r.source_guid),
      ]),
      hint,
    };
  };

  it("separates persons and events, the important ones first", () => {
    expect(
      view([
        rel("s", "e1", { important: true }),
        rel("s", "p1"),
        rel("s", "p2", { important: true }),
        rel("e2", "s"),
        rel("p2", "s"),
      ]),
    ).toMatchObject({
      outgoing: [
        ["person", 1, ["p2", "p1"]],
        ["event", 1, ["e1"]],
      ],
      incoming: [["event", ["e2"]]],
    });
  });

  it("lists an incoming relation only when there is none back", () => {
    const both = [rel("s", "p1"), rel("p1", "s")];
    expect(view(both).incoming).toEqual([]);
    expect(view(both.slice(1)).incoming).toEqual([["person", ["p1"]]]);
  });

  it("puts relations from question and cloze cards in one last group", () => {
    const all = [
      ...notes,
      note("q", { type: "qa" }),
      note("c", { type: "cloze" }),
      note("t", { type: "period" }),
    ];
    expect(
      view([rel("t", "s"), rel("c", "s"), rel("e1", "s"), rel("q", "s")], all)
        .incoming,
    ).toEqual([
      ["event", ["e1"]],
      ["period", ["t"]],
      ["card", ["c", "q"]],
    ]);
  });

  it("says when the card has room for a stored relation", () => {
    const important = rel("s", "p1", { important: true });
    expect(view([important, rel("s", "p2")]).hint).toBe(
      "The card has room: 1 more relation can be important.",
    );
    expect(view([important]).hint).toBeNull();
  });

  it("does not count relations of a type that has no room", () => {
    const people = Array.from({ length: 6 }, (_, i) => note(`q${String(i)}`));
    const relations = [
      ...people.slice(0, 5).map((p) => rel("s", p.guid, { important: true })),
      rel("s", "q5"),
      rel("s", "e1"),
      rel("s", "e2"),
    ];
    expect(view(relations, [...notes, ...people]).hint).toBe(
      "The card has room: 2 more relations can be important.",
    );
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
    expect(targetLabel(notes[1] as Note, THIS_YEAR)).toBe("B (1815-1852)");
    expect(targetLabel(notes[0] as Note, THIS_YEAR)).toBe("A");
    const living = note("l", { date_start: "1956" });
    expect(targetLabel(living, THIS_YEAR)).toBe("L (born 1956)");
  });
});

describe("targetChoices", () => {
  it("adds the type only when two labels are equal", () => {
    const choices = targetChoices(
      [
        note("a", { name: "Rome" }),
        note("b", { name: "Rome", type: "event" }),
        note("c", { name: "Ada" }),
      ],
      THIS_YEAR,
    );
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
    expect(choiceProblem("B", notes, "a", out, THIS_YEAR)).toMatch(
      /choose .* from the list/i,
    );
    expect(choiceProblem("", notes, "a", out, THIS_YEAR)).toMatch(
      /choose .* from the list/i,
    );
  });

  it("says when the target is already related", () => {
    expect(choiceProblem("C", notes, "a", out, THIS_YEAR)).toBe(
      '"C" is already related',
    );
  });

  it("refuses the note itself", () => {
    expect(choiceProblem("A", notes, "a", out, THIS_YEAR)).toBe(
      "A note cannot relate to itself",
    );
  });
});

describe("addNotice", () => {
  it("tells when the new relation is not important", () => {
    expect(addNotice([rel("a", "b", { important: true })], "b")).toBeNull();
    expect(addNotice([rel("a", "b")], "b")).toMatch(
      /not as important.*already has 5/,
    );
    expect(addNotice([], "b")).toBeNull();
  });
});

describe("canHaveReverse", () => {
  it("is false for questions only", () => {
    expect(canHaveReverse("person")).toBe(true);
    expect(canHaveReverse("event")).toBe(true);
    expect(canHaveReverse("qa")).toBe(false);
    expect(canHaveReverse("cloze")).toBe(false);
    expect(canHaveReverse("period")).toBe(true);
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

  it("drops the errors of a full card when another operation succeeds", () => {
    const full = withOutcome({}, "row-1", {
      ok: false,
      errors: [
        { op: 0, field: "important", code: "no_free_slot", message: "" },
      ],
    });
    expect(withOutcome(full, "row-2", fail)).toHaveProperty("row-1");
    expect(
      withOutcome(full, "row-2", { ok: true, result: {} as never }),
    ).toEqual({});
  });
});
