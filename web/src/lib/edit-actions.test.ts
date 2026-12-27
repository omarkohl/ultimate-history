import { describe, expect, it } from "vitest";
import { ApiError, type Changeset, type Note, type Snapshot } from "./api";
import { createEditActions } from "./edit-actions";
import { createSnapshotStore } from "./store";
import { result } from "../../test/result";

function server() {
  let note: Note = {
    id: "id-a",
    guid: "a",
    type: "person",
    name: "Ada",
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
    tags: ["r"],
    translations: {},
    version: "v0",
  };
  let revision = 0;
  const seen: Changeset[] = [];
  const snap = (): Snapshot => ({
    boot: "b",
    revision,
    notes: [note],
    relations: [],
    tags: [],
  });
  const client = {
    getSnapshot: () => Promise.resolve(snap()),
    subscribe: () => () => undefined,
    postChangeset: async (cs: Changeset) => {
      seen.push(cs);
      await new Promise((r) => setTimeout(r, 5));
      const op = cs.ops[0];
      if (op?.op !== "update_note") {
        throw new ApiError(422);
      }
      if (op.version !== note.version) {
        throw new ApiError(409, [
          {
            op: 0,
            field: "version",
            code: "version_conflict",
            message: "stale",
          },
        ]);
      }
      revision += 1;
      note = {
        ...note,
        ...op.fields,
        tags: op.tags ?? note.tags,
        version: `v${String(revision)}`,
      };
      return result({ revision, versions: { a: note.version } });
    },
  };
  return { client, seen, current: () => note };
}

describe("saveTags", () => {
  it("keeps every tag when changes are sent in quick succession", async () => {
    const s = server();
    const store = createSnapshotStore(s.client);
    await store.getState().load();
    const actions = createEditActions(store);

    const first = actions.saveTags("a", ["r", "p"]);
    const second = actions.saveTags("a", ["r", "p", "q"]);
    const [one, two] = await Promise.all([first, second]);

    expect(one?.ok && two?.ok).toBe(true);
    expect(s.current().tags).toEqual(["r", "p", "q"]);
  });

  it("sends nothing when the tags are unchanged", async () => {
    const s = server();
    const store = createSnapshotStore(s.client);
    await store.getState().load();

    const outcome = await createEditActions(store).saveTags("a", ["r"]);

    expect(outcome).toBeNull();
    expect(s.seen).toHaveLength(0);
  });

  it("reports a failure of the last request", async () => {
    const s = server();
    const store = createSnapshotStore(s.client);
    await store.getState().load();
    const actions = createEditActions(store);

    const outcome = await actions.saveTags("missing", ["x"]);

    expect(outcome?.ok).toBe(false);
  });
});

describe("saveField", () => {
  it("saves fields that were opened before an own save changed the version", async () => {
    const s = server();
    const store = createSnapshotStore(s.client);
    await store.getState().load();
    const actions = createEditActions(store);

    const outcomes = await Promise.all([
      actions.saveField("a", "name", "Bob", "v0"),
      actions.saveTags("a", ["r", "p"]),
      actions.saveField("a", "notes", "late", "v0"),
    ]);

    expect(outcomes.map((o) => o?.ok)).toEqual([true, true, true]);
    expect(s.current()).toMatchObject({
      name: "Bob",
      notes: "late",
      tags: ["r", "p"],
    });
  });

  it("reports a conflict when somebody else changed the note", async () => {
    const s = server();
    const store = createSnapshotStore(s.client);
    await store.getState().load();
    await createEditActions(store).saveTags("a", ["r", "p"]);

    const outcome = await createEditActions(store).saveField(
      "a",
      "name",
      "Bob",
      "v0",
    );

    expect(outcome?.ok).toBe(false);
    if (outcome && !outcome.ok) {
      expect(outcome.errors.map((e) => e.message)).toEqual(["stale"]);
    }
  });

  it("sends nothing when the value is unchanged", async () => {
    const s = server();
    const store = createSnapshotStore(s.client);
    await store.getState().load();

    const outcome = await createEditActions(store).saveField(
      "a",
      "name",
      " Ada ",
      "v0",
    );

    expect(outcome).toBeNull();
    expect(s.seen).toHaveLength(0);
  });
});

describe("translations", () => {
  it("saves one text of the language and marks one as still correct", async () => {
    const s = server();
    const store = createSnapshotStore(s.client);
    await store.getState().load();
    const actions = createEditActions(store);

    await actions.saveField("a", "translations.de.name", " Adele ", "v0");
    await actions.keepTranslation("a", "de", "name");
    const same = await actions.saveField("a", "translations.de.name", "", "v0");

    expect(same).toBeNull();
    expect(s.seen.map((c) => c.ops[0])).toMatchObject([
      { fields: {}, translations: { de: { name: "Adele" } }, version: "v0" },
      { fields: {}, checked: { de: { name: true } }, version: "v1" },
    ]);
    expect((await actions.keepTranslation("gone", "de", "name")).ok).toBe(
      false,
    );
  });
});
