import { describe, expect, it } from "vitest";
import { ApiError, type Session } from "./api";
import { allows, createSessionStore } from "./session";

const LOCAL: Session = {
  hosted: false,
  can_edit: true,
  can_publish: true,
  can_login: false,
  user: null,
  privacy: null,
  version: "",
};
const VISITOR: Session = {
  hosted: true,
  can_edit: false,
  can_publish: false,
  can_login: true,
  user: null,
  privacy: null,
  version: "",
};
const EDITOR: Session = {
  ...VISITOR,
  can_edit: true,
  can_publish: true,
  user: "ed",
};

describe("allows", () => {
  it("allows everything in the local app", () => {
    expect(allows(LOCAL, "sync")).toBe(true);
    expect(allows(LOCAL, "edit")).toBe(true);
  });

  it("lets visitors look around only", () => {
    for (const action of ["palette", "next", "timeline", "graph", "help"]) {
      expect(allows(VISITOR, action), action).toBe(true);
    }
    for (const action of ["edit", "new-note", "undo", "toggle-anki", "sync"]) {
      expect(allows(VISITOR, action), action).toBe(false);
    }
  });

  it("lets editors edit on a server, but not sync with Anki", () => {
    expect(allows(EDITOR, "edit")).toBe(true);
    expect(allows(EDITOR, "sync")).toBe(false);
  });
});

describe("session store", () => {
  it("knows the session after loading", async () => {
    const store = createSessionStore({
      getSession: () => Promise.resolve(EDITOR),
      postLogout: () => Promise.resolve(),
    });
    expect(store.getState().session).toBeNull();
    await store.getState().load();
    expect(store.getState().session).toEqual(EDITOR);
  });

  it("leaves the decision to the server when it cannot read the session", async () => {
    const store = createSessionStore({
      getSession: () => Promise.reject(new ApiError(500)),
      postLogout: () => Promise.resolve(),
    });
    await store.getState().load();
    expect(store.getState().session).toEqual(LOCAL);
  });

  it("is a visitor again after signing out", async () => {
    let current = EDITOR;
    const store = createSessionStore({
      getSession: () => Promise.resolve(current),
      postLogout: () => {
        current = VISITOR;
        return Promise.resolve();
      },
    });
    await store.getState().load();
    await store.getState().logout();
    expect(store.getState().session).toEqual(VISITOR);
  });
});
