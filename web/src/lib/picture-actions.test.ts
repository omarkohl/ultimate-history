import { describe, expect, it } from "vitest";
import { ApiError, type Note, type Snapshot } from "./api";
import { createPictureActions } from "./picture-actions";
import { createSnapshotStore } from "./store";
import { result } from "../../test/result";

const person = (over: Partial<Note> = {}): Note => ({
  id: "id-p1",
  guid: "p1",
  type: "person",
  name: "P",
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
  version: "v0",
  ...over,
});

function setup() {
  let current = person();
  let revision = 0;
  const posted: { id: string; name: string; type: string; alt: string }[] = [];
  const store = createSnapshotStore({
    getSnapshot: () =>
      Promise.resolve({
        boot: "b",
        revision,
        notes: [current],
        relations: [],
        tags: [],
      } satisfies Snapshot),
    subscribe: () => () => undefined,
    postChangeset: () => {
      revision += 1;
      current = person({ picture: "", picture_alt: "", version: "v2" });
      return Promise.resolve(result({ revision }));
    },
  });
  const upload = (id: string, file: File, alt: string) => {
    posted.push({ id, name: file.name, type: file.type, alt });
    if (file.name === "bad.png") {
      return Promise.reject(
        new ApiError(422, [
          { op: 0, field: "file", code: "bad_upload", message: "no" },
        ]),
      );
    }
    revision += 1;
    current = person({ picture: "uh_p.png", version: "v1" });
    return Promise.resolve(result({ revision }));
  };
  return { store, posted, actions: createPictureActions(store, upload) };
}

describe("setPicture", () => {
  it("uploads for the note id and shows the new picture", async () => {
    const { store, posted, actions } = setup();
    await store.getState().load();
    const png = new File(["x"], "a.png", { type: "image/png" });

    const outcome = await actions.setPicture(person(), png, "A face");

    expect(outcome.ok).toBe(true);
    expect(posted).toEqual([
      { id: "id-p1", name: "a.png", type: "image/png", alt: "A face" },
    ]);
    expect(store.getState().byGuid.get("p1")?.picture).toBe("uh_p.png");
  });

  it("refuses a bad file without calling the server", async () => {
    const { posted, actions } = setup();

    const outcome = await actions.setPicture(
      person(),
      new File(["x"], "a.gif", { type: "image/gif" }),
      "",
    );

    expect(outcome.ok).toBe(false);
    expect(!outcome.ok && outcome.errors[0]?.message).toMatch(/JPG or PNG/);
    expect(posted).toEqual([]);
  });

  it("returns the server errors", async () => {
    const { actions } = setup();

    const outcome = await actions.setPicture(
      person(),
      new File(["x"], "bad.png", { type: "image/png" }),
      "",
    );

    expect(!outcome.ok && outcome.errors.map((e) => e.code)).toEqual([
      "bad_upload",
    ]);
  });

  it("names a pasted image so the server accepts it", async () => {
    const { posted, actions } = setup();

    await actions.setPicture(
      person(),
      new File(["x"], "", { type: "image/png" }),
      "",
    );

    expect(posted[0]?.name).toBe("pasted.png");
  });
});

describe("removePicture", () => {
  it("removes the picture through a changeset", async () => {
    const { store, actions } = setup();
    await store.getState().load();

    const outcome = await actions.removePicture(person({ picture: "x.png" }));

    expect(outcome.ok).toBe(true);
    expect(store.getState().byGuid.get("p1")?.picture).toBe("");
  });
});
