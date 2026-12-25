import { describe, expect, it } from "vitest";
import { ApiError, type Draft, type DraftChange } from "./api";
import { byNote, changeLabel, createDraftStore, difference } from "./draft";

const change = (over: Partial<DraftChange> = {}): DraftChange => ({
  key: "a.notes",
  note_id: "a",
  note_title: "Ada",
  note_type: "person",
  field: "notes",
  target_title: "",
  old: "",
  new: "x",
  image: null,
  conflict: null,
  can_keep: true,
  ...over,
});

describe("difference", () => {
  it("shows only the words that changed", () => {
    expect(difference("born in 1890 in Ulm", "born in 1891 in Ulm")).toEqual({
      start: "born in ",
      old: "1890",
      new: "1891",
      end: " in Ulm",
    });
  });

  it("works for added, removed and equal text", () => {
    expect(difference("", "new")).toEqual({
      start: "",
      old: "",
      new: "new",
      end: "",
    });
    expect(difference("a b c", "a c")).toMatchObject({ old: "b ", new: "" });
    expect(difference("a a", "a a a")).toMatchObject({ old: "" });
    expect(difference("same", "same")).toMatchObject({ old: "", new: "" });
  });
});

describe("labels and groups", () => {
  it("names what changed like the editor does", () => {
    const { note_type } = change();
    expect(changeLabel(change({ field: "date_start" }))).toBe("Birth");
    expect(changeLabel(change({ field: "relation", target_title: "Bo" }))).toBe(
      "Relation to Bo",
    );
    expect(changeLabel(change({ field: "note" }))).toBe("New note");
    expect(changeLabel(change({ field: "note", new: "" }))).toBe(
      "Deleted note",
    );
    expect(changeLabel(change({ field: "picture", note_type }))).toBe(
      "Picture",
    );
    expect(changeLabel(change({ field: "notes", note_type: null }))).toBe(
      "Notes",
    );
  });

  it("puts the changes of a note together", () => {
    const list = [
      change(),
      change({ key: "b.notes", note_id: "b", note_title: "Bo" }),
      change({ key: "a.name" }),
    ];
    expect(byNote(list).map((g) => [g.title, g.changes.length])).toEqual([
      ["Ada", 2],
      ["Bo", 1],
    ]);
  });
});

const EMPTY: Draft = { changes: [], sent_at: null, outcome: null };

describe("draft store", () => {
  function setup(fail?: string) {
    let draft: Draft = { ...EMPTY, changes: [change()] };
    let reloads = 0;
    const sent: unknown[] = [];
    const store = createDraftStore({
      getDraft: () => Promise.resolve(draft),
      postDraft: (action, body) => {
        sent.push([action, body]);
        if (fail !== undefined) {
          return Promise.reject(
            new ApiError(409, [
              { op: null, field: "", code: "x", message: fail },
            ]),
          );
        }
        draft = EMPTY;
        return Promise.resolve();
      },
      reload: () => {
        reloads++;
        return Promise.resolve();
      },
    });
    return { store, sent, reloads: () => reloads };
  }

  it("publishes and then shows an empty draft and the fresh notes", async () => {
    const { store, sent, reloads } = setup();
    await store.getState().load();
    expect(store.getState().draft?.changes).toHaveLength(1);
    expect(await store.getState().act("publish", { message: "better" })).toBe(
      true,
    );
    expect(sent).toEqual([["publish", { message: "better" }]]);
    expect(store.getState().draft?.changes).toEqual([]);
    expect(reloads()).toBe(1);
  });

  it("says why an action was refused", async () => {
    const { store } = setup("decide each conflict first");
    await store.getState().load();
    expect(await store.getState().act("publish", { message: "" })).toBe(false);
    expect(store.getState()).toMatchObject({
      error: "decide each conflict first",
      busy: false,
    });
    expect(store.getState().draft?.changes).toHaveLength(1);
  });

  it("keeps the list when the server does not answer", async () => {
    let up = true;
    const store = createDraftStore({
      getDraft: () =>
        up
          ? Promise.resolve({ ...EMPTY, changes: [change()] })
          : Promise.reject(new TypeError("Failed to fetch")),
      postDraft: () => Promise.resolve(),
      reload: () => Promise.resolve(),
    });
    await store.getState().load();
    up = false;
    await store.getState().load();
    expect(store.getState().draft?.changes).toHaveLength(1);
    expect(store.getState().error).toMatch(/does not answer/);
  });
});
