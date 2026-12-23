import { describe, expect, it } from "vitest";
import { ApiError, type Changeset, type Note, type Snapshot } from "./api";
import { draftOf, splitErrors, updateChangeset } from "./editor";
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
        tags: op.tags ?? note.tags,
        version: `v${String(revision)}`,
      };
      return result({ revision });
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

describe("version conflict", () => {
  it("arrives as a general error while a field is edited", async () => {
    const s = server();
    const store = createSnapshotStore(s.client);
    await store.getState().load();
    const stale = store.getState().byGuid.get("a");
    if (!stale) {
      throw new Error("missing note");
    }
    await createEditActions(store).saveTags("a", ["r", "p"]);

    const draft = draftOf(stale);
    draft.fields.name = "Bob";
    const changeset = updateChangeset(stale, draft, "v0");
    const outcome = changeset ? await store.getState().apply(changeset) : null;

    expect(outcome?.ok).toBe(false);
    if (outcome && !outcome.ok) {
      expect(splitErrors(outcome.errors, ["name", "tags"]).general).toEqual([
        "stale",
      ]);
    }
  });
});
