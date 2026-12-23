import { describe, expect, it, vi } from "vitest";
import { ApiError, type ApiErrorItem, type Status } from "./api";
import { createStatusStore, summarize, type StatusClient } from "./status";

const error = (message: string): ApiErrorItem => ({
  op: null,
  field: "",
  code: "bad",
  message,
});

function status(over: Partial<Status> = {}): Status {
  return {
    revision: 1,
    files_valid: true,
    errors: [],
    last_sync: null,
    merge_failed: false,
    ...over,
  };
}

function client(over: Partial<StatusClient> = {}): StatusClient {
  return {
    getStatus: () => Promise.resolve(status()),
    runSync: () => Promise.resolve({ errors: [] }),
    ...over,
  };
}

describe("status store", () => {
  it("refresh keeps the server status", async () => {
    const store = createStatusStore(
      client({
        getStatus: () =>
          Promise.resolve(
            status({ files_valid: false, errors: [error("conflict")] }),
          ),
      }),
    );
    await store.getState().refresh();
    expect(store.getState().status?.errors).toEqual([error("conflict")]);
  });

  it("a failed refresh is shown as a failure", async () => {
    const store = createStatusStore(
      client({ getStatus: () => Promise.reject(new Error("down")) }),
    );
    await store.getState().refresh();
    expect(store.getState().readFailure).toBe(
      "Could not read the status: down",
    );
  });

  it("a later successful refresh clears the read failure", async () => {
    let fail = true;
    const store = createStatusStore(
      client({
        getStatus: () =>
          fail ? Promise.reject(new Error("down")) : Promise.resolve(status()),
      }),
    );
    await store.getState().refresh();
    fail = false;
    await store.getState().refresh();
    expect(store.getState().readFailure).toBeNull();
  });

  it("keeps the error of a failed run when the refresh fails too", async () => {
    const store = createStatusStore(
      client({
        getStatus: () => Promise.reject(new Error("down")),
        runSync: () =>
          Promise.reject(new ApiError(500, [error("brain-brew failed")])),
      }),
    );
    await store.getState().run("sync");
    expect(store.getState().failure).toBe("Sync failed: brain-brew failed");
    expect(store.getState().readFailure).toBe(
      "Could not read the status: down",
    );
  });

  it("sync reports validation errors and refreshes the status", async () => {
    const getStatus = vi.fn(() => Promise.resolve(status({ revision: 2 })));
    const store = createStatusStore(
      client({
        getStatus,
        runSync: () => Promise.resolve({ errors: [error("dup")] }),
      }),
    );
    await store.getState().run("sync");
    const s = store.getState();
    expect(s.running).toBeNull();
    expect(s.outcome).toEqual({ kind: "sync", errors: [error("dup")] });
    expect(s.status?.revision).toBe(2);
  });

  it("shows the server message when the run fails", async () => {
    const store = createStatusStore(
      client({
        runSync: () =>
          Promise.reject(new ApiError(500, [error("brain-brew failed")])),
      }),
    );
    await store.getState().run("import-anki");
    expect(store.getState().failure).toBe("Import failed: brain-brew failed");
    expect(store.getState().outcome).toBeNull();
    store.getState().dismiss();
    expect(store.getState().failure).toBeNull();
  });

  it("ignores a second run while one is running", async () => {
    let finish: () => void = () => undefined;
    const runSync = vi.fn(
      () =>
        new Promise<{ errors: ApiErrorItem[] }>((resolve) => {
          finish = () => {
            resolve({ errors: [] });
          };
        }),
    );
    const store = createStatusStore(client({ runSync }));
    const first = store.getState().run("sync");
    expect(store.getState().running).toBe("sync");
    await store.getState().run("import-anki");
    finish();
    await first;
    expect(runSync).toHaveBeenCalledTimes(1);
  });
});

describe("summarize", () => {
  it("names invalid files first", () => {
    expect(
      summarize(
        status({ files_valid: false, errors: [error("a"), error("b")] }),
        null,
      ),
    ).toBe("Data files are invalid (2 errors); writes are refused");
  });

  it("describes the last sync", () => {
    const last = { at: "2026-10-21T10:00:00+00:00", ok: true, error_count: 0 };
    expect(
      summarize(status({ last_sync: { ...last, message: "" } }), null),
    ).toMatch(/^Last sync \d\d:\d\d: no validation errors$/);
    expect(
      summarize(
        status({
          last_sync: { ...last, ok: false, error_count: 1, message: "" },
        }),
        null,
      ),
    ).toMatch(/^Last sync \d\d:\d\d: 1 validation error$/);
  });

  it("says when nothing ran yet", () => {
    expect(summarize(status(), null)).toBe("No sync yet");
    expect(summarize(null, null)).toBe("");
  });

  it("tells editors of a server where their edits are", () => {
    expect(summarize(status({ unpublished: 0 }), null)).toBe(
      "All edits are in the review branch",
    );
    expect(summarize(status({ unpublished: 2 }), null)).toBe(
      "Saved; 2 edits on the way to the review branch",
    );
    expect(
      summarize(status({ unpublished: 0, merge_failed: true }), null),
    ).toContain("could not be merged");
  });

  it("shows the busy state", () => {
    expect(summarize(status(), "sync")).toBe("Syncing...");
    expect(summarize(status(), "import-anki")).toBe("Importing Anki edits...");
  });
});
