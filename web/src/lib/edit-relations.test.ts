import { describe, expect, it } from "vitest";
import {
  ApiError,
  type Changeset,
  type Note,
  type Relation,
  type Snapshot,
} from "./api";
import { createEditActions } from "./edit-actions";
import { createSnapshotStore } from "./store";
import { result } from "../../test/result";

function person(guid: string): Note {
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
    version: "v0",
  };
}

type Failure = ApiError | Error | null;

const event = (guid: string): Note => ({
  ...person(guid),
  type: "event",
  name: guid.toUpperCase(),
});

function server(initial: Relation[] = [], limit = 5) {
  let relations = initial;
  let revision = 0;
  let failure: Failure = null;
  const seen: Changeset[] = [];
  let touched: Relation[] = [];
  const notes = [...["a", "b", "c"].map(person), event("e")];
  const typeOf = (guid: string) => notes.find((n) => n.guid === guid)?.type;
  const put = (
    s: string,
    t: string,
    description: string,
    important: boolean | null | undefined,
  ) => {
    const old = relations.find(
      (r) => r.source_guid === s && r.target_guid === t,
    );
    const used = relations.filter(
      (r) =>
        r.source_guid === s &&
        r.important &&
        r !== old &&
        typeOf(r.target_guid) === typeOf(t),
    ).length;
    const want = important ?? old?.important ?? used < limit;
    if (want && used >= limit) {
      throw new ApiError(422, [
        { op: 0, field: "important", code: "no_free_slot", message: "full" },
      ]);
    }
    const next = {
      source_id: `id-${s}`,
      source_guid: s,
      source_title: s,
      target_id: `id-${t}`,
      target_guid: t,
      target_title: t,
      description,
      important: want,
      one_way: false,
      translations: {},
    };
    relations = [...relations.filter((r) => r !== old), next];
    touched.push(next);
  };
  const client = {
    getSnapshot: () =>
      Promise.resolve({
        boot: "b",
        revision,
        notes,
        relations,
        tags: [],
      } satisfies Snapshot),
    subscribe: () => () => undefined,
    postChangeset: async (cs: Changeset) => {
      seen.push(cs);
      touched = [];
      await new Promise((r) => setTimeout(r, 5));
      if (failure) {
        const f = failure;
        failure = null;
        throw f;
      }
      for (const op of cs.ops) {
        if (op.op === "delete_relation") {
          relations = relations.filter(
            (r) =>
              r.source_guid !== op.source.guid ||
              r.target_guid !== op.target.guid,
          );
        } else if (op.op === "set_relation") {
          const s = op.source.guid ?? "";
          const t = op.target.guid ?? "";
          put(s, t, op.description, op.important);
          if (op.reverse_description != null) {
            put(t, s, op.reverse_description, undefined);
          }
        }
      }
      revision += 1;
      return result({ revision, relations: touched });
    },
  };
  return {
    client,
    seen,
    relations: () => relations,
    failWith: (f: Failure) => {
      failure = f;
    },
  };
}

async function setup(initial: Relation[] = [], limit = 5) {
  const s = server(initial, limit);
  const store = createSnapshotStore(s.client);
  await store.getState().load();
  return { s, store, actions: createEditActions(store) };
}

const link = (over: Partial<Relation>): Relation => ({
  source_id: "id-a",
  source_guid: "a",
  source_title: "a",
  target_id: "id-b",
  target_guid: "b",
  target_title: "b",
  description: "",
  important: false,
  one_way: false,
  translations: {},
  ...over,
});

describe("relation actions", () => {
  it("marks a new relation as important when a star is free", async () => {
    const { s, actions } = await setup();
    const outcome = await actions.describeRelation("a", "b", "en", "friend");
    expect(outcome.ok).toBe(true);
    expect(s.relations()).toMatchObject([
      { description: "friend", important: true },
    ]);
  });

  it("toggles twice to the original state when pressed in quick succession", async () => {
    const { s, actions } = await setup([link({ important: true })]);
    const first = actions.toggleAnki("a", "b");
    const second = actions.toggleAnki("a", "b");
    await Promise.all([first, second]);
    expect(s.relations()[0]?.important).toBe(true);
    expect(s.seen).toHaveLength(2);
  });

  it("marks a relation as one-way and keeps its text", async () => {
    const { s, actions } = await setup([link({ description: "friend" })]);
    await actions.markOneWay("a", "b", true);
    expect(s.seen[0]?.ops).toMatchObject([
      { op: "set_relation", description: "friend", one_way: true },
    ]);
    expect((await actions.markOneWay("a", "c", true)).ok).toBe(false);
  });

  it("shows the server refusal when all stars are used", async () => {
    const { actions } = await setup([link({ important: false })], 0);
    const outcome = await actions.toggleAnki("a", "b");
    expect(outcome.ok).toBe(false);
    if (!outcome.ok) {
      expect(outcome.errors.map((e) => e.message)).toEqual(["full"]);
    }
  });

  it("returns network failures and conflicts as errors", async () => {
    const { s, actions } = await setup();
    s.failWith(new TypeError("Failed to fetch"));
    const offline = await actions.describeRelation("a", "b", "en", "");
    expect(offline.ok).toBe(false);
    s.failWith(
      new ApiError(409, [
        { op: 0, field: "version", code: "version_conflict", message: "stale" },
      ]),
    );
    const conflict = await actions.removeRelation("a", "b");
    expect(!conflict.ok && conflict.errors[0]?.message).toBe("stale");
  });

  it("creates the reverse relation with its own description", async () => {
    const { s, actions } = await setup();
    await actions.describeRelation("a", "b", "en", "fwd", "back");
    expect(
      s.relations().map((r) => [r.source_guid, r.target_guid, r.description]),
    ).toEqual([
      ["a", "b", "fwd"],
      ["b", "a", "back"],
    ]);
  });

  it("changes only the text in the language that a person uses", async () => {
    const { s, actions } = await setup([link({ description: "friend" })]);
    await actions.describeRelation("a", "b", "es", " amigo ", "conocido");
    expect(s.seen[0]?.ops).toEqual([
      {
        op: "set_relation",
        source: { guid: "a" },
        target: { guid: "b" },
        description: "friend",
        translations: { es: "amigo" },
      },
      {
        op: "set_relation",
        source: { guid: "b" },
        target: { guid: "a" },
        description: "",
        translations: { es: "conocido" },
      },
    ]);
  });

  it("counts stars per target type", async () => {
    const { s, actions } = await setup([], 1);
    await actions.describeRelation("a", "b", "en", "");
    const event = await actions.describeRelation("a", "e", "en", "");
    const person = await actions.describeRelation("a", "c", "en", "");
    expect(event.ok && event.result.relations[0]?.important).toBe(true);
    expect(person.ok && person.result.relations[0]?.important).toBe(false);
    expect(s.relations().filter((r) => r.important)).toHaveLength(2);
  });

  it("reports a toggle of a missing relation", async () => {
    const { actions } = await setup();
    const outcome = await actions.toggleAnki("a", "c");
    expect(outcome.ok).toBe(false);
  });

  it("removes a relation", async () => {
    const { s, actions } = await setup([link({})]);
    await actions.removeRelation("a", "b");
    expect(s.relations()).toEqual([]);
  });

  it("keeps a failed save from blocking the next one", async () => {
    const { s, actions } = await setup();
    s.failWith(new TypeError("down"));
    const bad = actions.describeRelation("a", "b", "en", "x");
    const good = actions.describeRelation("a", "c", "en", "y");
    const [one, two] = await Promise.all([bad, good]);
    expect(one.ok).toBe(false);
    expect(two.ok).toBe(true);
    expect(s.relations().map((r) => r.target_guid)).toEqual(["c"]);
  });
});
