import { describe, expect, it, vi } from "vitest";
import {
  ApiError,
  type Changeset,
  type ChangesetResult,
  type Note,
  type Relation,
  type Snapshot,
} from "./api";
import { createSnapshotStore, type Client } from "./store";
import { result } from "../../test/result";

function note(guid: string, over: Partial<Note> = {}): Note {
  return {
    id: `id-${guid}`,
    guid,
    type: "person",
    name: guid,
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

function renameOp(name: string): Changeset["ops"][number] {
  return {
    op: "update_note",
    note: { guid: "a" },
    version: "v2",
    fields: { name },
  };
}

function relation(source: string, target: string): Relation {
  return {
    source_id: `id-${source}`,
    source_guid: source,
    source_title: source,
    target_id: `id-${target}`,
    target_guid: target,
    target_title: target,
    description: "d",
    important: false,
    one_way: false,
    translations: {},
  };
}

function snapshot(revision: number, over: Partial<Snapshot> = {}): Snapshot {
  return {
    boot: "b1",
    revision,
    notes: [note("a"), note("b", { type: "event" })],
    relations: [relation("a", "b")],
    tags: [],
    ...over,
  };
}

interface Fake extends Client {
  served: Snapshot;
  fetches: number;
  push: (revision: number) => void;
  connection: (up: boolean) => void;
  failNext: boolean;
  respond: (cs: Changeset) => Promise<ChangesetResult>;
}

function fake(initial: Snapshot): Fake {
  let listener: ((revision: number) => void) | null = null;
  let link: ((up: boolean) => void) | null = null;
  const f: Fake = {
    served: initial,
    fetches: 0,
    failNext: false,
    push: (revision) => listener?.(revision),
    connection: (up) => link?.(up),
    respond: () => Promise.resolve(result({ revision: 0 })),
    getSnapshot: () => {
      f.fetches += 1;
      if (f.failNext) {
        f.failNext = false;
        return Promise.reject(new ApiError(503));
      }
      return Promise.resolve(f.served);
    },
    postChangeset: (cs) => f.respond(cs),
    subscribe: (cb, onConnection) => {
      listener = cb;
      link = onConnection;
      return () => {
        listener = null;
        link = null;
      };
    },
  };
  return f;
}

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

const update = (guid: string, name: string): Changeset => ({
  actor: "local",
  dry_run: false,
  ops: [
    {
      op: "update_note",
      note: { guid },
      version: "v1",
      fields: { name },
    },
  ],
});

describe("load", () => {
  it("indexes notes by id, guid and type", async () => {
    const store = createSnapshotStore(fake(snapshot(1)));

    await store.getState().load();

    const s = store.getState();
    expect(s.status).toBe("ready");
    expect(s.byId.get("id-a")?.guid).toBe("a");
    expect(s.byGuid.get("b")?.type).toBe("event");
    expect(s.byType.person.map((n) => n.guid)).toEqual(["a"]);
    expect(s.byType.qa).toEqual([]);
  });

  it("shows the error and keeps the old snapshot when a refetch fails", async () => {
    const api = fake(snapshot(1));
    const store = createSnapshotStore(api);
    await store.getState().load();

    api.failNext = true;
    await store.getState().load();

    const s = store.getState();
    expect(s.error).toMatch(/503/);
    expect(s.snapshot?.revision).toBe(1);
    await store.getState().load();
    expect(store.getState().error).toBeNull();
  });

  it("reports a failed first load as error status", async () => {
    const api = fake(snapshot(1));
    api.failNext = true;
    const store = createSnapshotStore(api);

    await store.getState().load();

    expect(store.getState().status).toBe("error");
  });
});

describe("apply", () => {
  it("shows the change at once, then takes the server snapshot", async () => {
    const api = fake(snapshot(1));
    const store = createSnapshotStore(api);
    await store.getState().load();
    let release: (r: ChangesetResult) => void = () => undefined;
    api.respond = () =>
      new Promise((resolve) => {
        release = resolve;
      });

    const pending = store.getState().apply(update("a", "New"));

    expect(store.getState().byGuid.get("a")?.name).toBe("New");
    expect(store.getState().byId.get("id-a")?.name).toBe("New");
    api.served = snapshot(2, {
      notes: [note("a", { name: "New", version: "v2" })],
    });
    release(result({ revision: 2 }));
    const outcome = await pending;

    expect(outcome.ok).toBe(true);
    expect(store.getState().snapshot?.revision).toBe(2);
    expect(store.getState().byGuid.get("a")?.version).toBe("v2");
  });

  it("with early, answers on the write result and keeps the prediction until the snapshot arrives", async () => {
    const api = fake(snapshot(1));
    const store = createSnapshotStore(api);
    await store.getState().load();
    let deliver: (s: Snapshot) => void = () => undefined;
    api.getSnapshot = () =>
      new Promise((resolve) => {
        deliver = resolve;
      });
    api.respond = () =>
      Promise.resolve(result({ revision: 2, versions: { a: "v2" } }));

    const outcome = await store
      .getState()
      .apply(update("a", "New"), { early: true });

    expect(outcome.ok).toBe(true);
    expect(store.getState().byGuid.get("a")?.name).toBe("New");
    expect(store.getState().byGuid.get("a")?.version).toBe("v2");
    deliver(
      snapshot(2, { notes: [note("a", { name: "New", version: "v2" })] }),
    );
    await flush();
    expect(store.getState().byGuid.get("a")?.version).toBe("v2");
  });

  it("rolls back and returns the errors when the server refuses", async () => {
    const api = fake(snapshot(1));
    const store = createSnapshotStore(api);
    await store.getState().load();
    const errors = [{ op: 0, field: "name", code: "empty", message: "no" }];
    api.respond = () => Promise.reject(new ApiError(422, errors));

    const outcome = await store.getState().apply(update("a", "Bad"));

    expect(outcome).toEqual({ ok: false, errors });
    expect(store.getState().byGuid.get("a")?.name).toBe("a");
  });

  it("turns a network failure into an error item and rolls back", async () => {
    const api = fake(snapshot(1));
    const store = createSnapshotStore(api);
    await store.getState().load();
    api.respond = () => Promise.reject(new TypeError("offline"));

    const outcome = await store.getState().apply(update("a", "X"));

    expect(outcome.ok).toBe(false);
    expect(!outcome.ok && outcome.errors[0]?.code).toBe("network");
    expect(store.getState().byGuid.get("a")?.name).toBe("a");
  });

  it("reports a refusal that has no error list", async () => {
    const api = fake(snapshot(1));
    const store = createSnapshotStore(api);
    api.respond = () => Promise.reject(new ApiError(500));

    const outcome = await store.getState().apply(update("a", "X"));

    expect(!outcome.ok && outcome.errors[0]?.code).toBe("http");
  });

  it("shows the server state again when two pending changesets both fail", async () => {
    const api = fake(snapshot(1));
    const store = createSnapshotStore(api);
    await store.getState().load();
    const fails: ((e: unknown) => void)[] = [];
    api.respond = () =>
      new Promise((_, reject) => {
        fails.push(reject);
      });
    const first = store.getState().apply(update("a", "One"));
    const second = store.getState().apply(update("b", "Two"));
    expect(store.getState().byGuid.get("b")?.name).toBe("Two");

    fails[0]?.(new ApiError(409));
    await first;
    expect(store.getState().byGuid.get("a")?.name).toBe("a");
    expect(store.getState().byGuid.get("b")?.name).toBe("Two");
    fails[1]?.(new ApiError(409));
    await second;

    expect(store.getState().byGuid.get("b")?.name).toBe("b");
  });

  it("keeps a pending change visible when a refetch lands meanwhile", async () => {
    const api = fake(snapshot(1));
    const store = createSnapshotStore(api);
    await store.getState().load();
    api.respond = () => new Promise(() => undefined);
    void store.getState().apply(update("a", "Mine"));

    await store.getState().load();

    expect(store.getState().byGuid.get("a")?.name).toBe("Mine");
  });

  it("does not undo a newer server snapshot when rolling back", async () => {
    const api = fake(snapshot(1));
    const store = createSnapshotStore(api);
    await store.getState().load();
    let fail: (e: unknown) => void = () => undefined;
    api.respond = () =>
      new Promise((_, reject) => {
        fail = reject;
      });
    const pending = store.getState().apply(update("a", "Mine"));
    api.served = snapshot(2, { notes: [note("a", { name: "Agent" })] });
    await store.getState().load();

    fail(new ApiError(409, []));
    await pending;

    expect(store.getState().byGuid.get("a")?.name).toBe("Agent");
  });

  it("applies tags, relation and delete ops optimistically", async () => {
    const api = fake(snapshot(1));
    const store = createSnapshotStore(api);
    await store.getState().load();
    api.respond = () => new Promise(() => undefined);

    void store.getState().apply({
      actor: "local",
      dry_run: false,
      ops: [
        { op: "update_note", note: { guid: "a" }, fields: {}, tags: ["t"] },
        {
          op: "set_relation",
          source: { guid: "b" },
          target: { guid: "a" },
          description: "back",
          important: true,
        },
        {
          op: "set_relation",
          source: { guid: "a" },
          target: { guid: "b" },
          description: "new",
        },
        {
          op: "delete_relation",
          source: { guid: "zz" },
          target: { guid: "b" },
        },
        { op: "update_note", note: { guid: "missing" }, fields: { name: "x" } },
      ],
    });

    const s = store.getState().snapshot;
    expect(s?.notes[0]?.tags).toEqual(["t"]);
    expect(s?.relations).toHaveLength(2);
    const ab = s?.relations.find((r) => r.source_guid === "a");
    expect(ab?.description).toBe("new");
    expect(s?.relations.find((r) => r.source_guid === "b")?.important).toBe(
      true,
    );

    void store.getState().apply({
      actor: "local",
      dry_run: false,
      ops: [
        { op: "delete_relation", source: { guid: "b" }, target: { guid: "a" } },
        { op: "delete_note", note: { guid: "b" }, force: true },
      ],
    });
    const after = store.getState().snapshot;
    expect(after?.notes.map((n) => n.guid)).toEqual(["a"]);
    expect(after?.relations.map((r) => r.source_guid)).toEqual([]);
  });

  it("predicts titles and waits for the server on what it cannot know", async () => {
    const api = fake(snapshot(1));
    const store = createSnapshotStore(api);
    await store.getState().load();
    api.respond = () => new Promise(() => undefined);

    void store.getState().apply({
      actor: "local",
      dry_run: false,
      ops: [
        { op: "update_note", note: { guid: "b" }, fields: { name: "" } },
        {
          op: "set_relation",
          source: { guid: "b" },
          target: { guid: "a" },
          description: "no important given",
        },
        {
          op: "set_relation",
          source: { guid: "a" },
          target: { guid: "b" },
          description: "with reverse",
          reverse_description: "r",
        },
      ],
    });

    const s = store.getState().snapshot;
    expect(s?.relations).toHaveLength(1);
    expect(s?.relations[0]?.description).toBe("d");
    expect(s?.relations[0]?.target_title).toBe("");
  });

  it("leaves ops it cannot predict to the server snapshot", async () => {
    const api = fake(snapshot(1));
    const store = createSnapshotStore(api);
    await store.getState().load();
    api.respond = () => new Promise(() => undefined);

    void store.getState().apply({
      actor: "local",
      dry_run: false,
      ops: [{ op: "create_note", type: "qa", fields: {}, tags: [] }],
    });

    expect(store.getState().snapshot?.notes).toHaveLength(2);
  });
});

describe("live updates", () => {
  it("refetches only when the announced revision is newer", async () => {
    const api = fake(snapshot(3));
    const store = createSnapshotStore(api);
    await store.getState().load();
    const stop = store.getState().startLive();
    const before = api.fetches;

    api.push(3);
    await flush();
    expect(api.fetches).toBe(before);

    api.served = snapshot(4, { notes: [note("c")] });
    api.push(4);
    await flush();

    expect(api.fetches).toBe(before + 1);
    expect(store.getState().byGuid.get("c")).toBeDefined();
    stop();
    api.push(5);
    await flush();
    expect(api.fetches).toBe(before + 1);
  });

  it("fetches again when a newer revision arrives during a fetch", async () => {
    const api = fake(snapshot(1));
    const store = createSnapshotStore(api);
    await store.getState().load();
    store.getState().startLive();
    api.served = snapshot(2);
    api.push(2);
    api.served = snapshot(3);
    api.push(3);

    await flush();

    expect(store.getState().snapshot?.revision).toBe(3);
  });

  it("accepts a lower revision from a restarted server", async () => {
    const api = fake(snapshot(5));
    const store = createSnapshotStore(api);
    await store.getState().load();
    api.served = snapshot(1, { boot: "b2", notes: [note("z")] });

    await store.getState().load();

    expect(store.getState().byGuid.get("z")).toBeDefined();
  });

  it("shows a lost connection and reloads when it returns", async () => {
    const api = fake(snapshot(1));
    const store = createSnapshotStore(api);
    await store.getState().load();
    store.getState().startLive();

    api.connection(false);
    expect(store.getState().error).toMatch(/connection/i);
    api.served = snapshot(1, { boot: "b2", notes: [note("z")] });
    api.connection(true);
    await flush();

    expect(store.getState().error).toBeNull();
    expect(store.getState().byGuid.get("z")).toBeDefined();
  });

  it("ignores a fetched snapshot older than the current one", async () => {
    const api = fake(snapshot(5));
    const store = createSnapshotStore(api);
    await store.getState().load();
    api.served = snapshot(4, { notes: [] });

    await store.getState().load();

    expect(store.getState().snapshot?.notes).toHaveLength(2);
  });
});

describe("default client", () => {
  it("talks to the API over fetch and EventSource", async () => {
    const urls: string[] = [];
    let listener: ((e: { data: string }) => void) | null = null;
    vi.stubGlobal("fetch", (url: string) => {
      urls.push(url);
      const body = url.endsWith("changesets")
        ? { revision: 2, inverse: { ops: [] } }
        : snapshot(2);
      return Promise.resolve(new Response(JSON.stringify(body)));
    });
    vi.stubGlobal(
      "EventSource",
      class {
        set onmessage(f: (e: { data: string }) => void) {
          listener = f;
        }
        close() {
          listener = null;
        }
      },
    );
    try {
      const store = createSnapshotStore();
      await store.getState().load();
      await store.getState().apply(update("a", "N"));
      const stop = store.getState().startLive();
      expect(listener).not.toBeNull();
      stop();

      expect(urls).toEqual([
        "/api/snapshot",
        "/api/changesets",
        "/api/snapshot",
      ]);
      expect(listener).toBeNull();
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe("dry run", () => {
  it("does not change the snapshot or refetch", async () => {
    const api = fake(snapshot(1));
    const store = createSnapshotStore(api);
    await store.getState().load();
    api.respond = () => Promise.resolve(result({ revision: 1 }));

    const outcome = await store
      .getState()
      .apply({ ...update("a", "Dry"), dry_run: true });

    expect(outcome.ok).toBe(true);
    expect(store.getState().byGuid.get("a")?.name).toBe("a");
    expect(api.fetches).toBe(1);
  });
});

describe("undo", () => {
  const inverse: Changeset = {
    actor: "local",
    dry_run: false,
    ops: [
      { op: "update_note", note: { guid: "a" }, version: "v2", fields: {} },
    ],
  };

  it("sends the inverse of the last change, newest first, and answers null when empty", async () => {
    const api = fake(snapshot(1));
    const store = createSnapshotStore(api);
    await store.getState().load();
    const sent: Changeset[] = [];
    api.respond = (cs) => {
      sent.push(cs);
      const name = sent.length === 1 ? "first" : "second";
      return Promise.resolve(
        result({
          revision: 2,
          inverse: {
            ...inverse,
            ops: [renameOp(name)],
          },
        }),
      );
    };
    await store.getState().apply(update("a", "One"));
    await store.getState().apply(update("a", "Two"));
    sent.length = 0;

    const outcome = await store.getState().undo();
    await store.getState().undo();
    const empty = await store.getState().undo();

    expect(outcome?.ok).toBe(true);
    expect(sent.map((cs) => cs.ops[0])).toMatchObject([
      { fields: { name: "second" } },
      { fields: { name: "first" } },
    ]);
    expect(empty).toBeNull();
  });

  it("does not record dry runs, refusals or the undo itself", async () => {
    const api = fake(snapshot(1));
    const store = createSnapshotStore(api);
    await store.getState().load();
    api.respond = () => Promise.resolve(result({ revision: 2, inverse }));

    await store.getState().apply({ ...update("a", "Dry"), dry_run: true });
    expect(await store.getState().undo()).toBeNull();

    api.respond = () => Promise.reject(new ApiError(409));
    await store.getState().apply(update("a", "Refused"));
    expect(await store.getState().undo()).toBeNull();

    api.respond = () => Promise.resolve(result({ revision: 2, inverse }));
    await store.getState().apply(update("a", "Real"));
    await store.getState().undo();
    expect(await store.getState().undo()).toBeNull();
  });

  it("returns the errors when the server refuses the inverse", async () => {
    const api = fake(snapshot(1));
    const store = createSnapshotStore(api);
    await store.getState().load();
    api.respond = () => Promise.resolve(result({ revision: 2, inverse }));
    await store.getState().apply(update("a", "Real"));

    api.respond = () =>
      Promise.reject(
        new ApiError(409, [
          { op: null, field: "", code: "conflict", message: "changed" },
        ]),
      );
    const outcome = await store.getState().undo();

    expect(outcome?.ok).toBe(false);
    expect(await store.getState().undo()).toBeNull();
  });

  it("skips changes with no inverse ops", async () => {
    const api = fake(snapshot(1));
    const store = createSnapshotStore(api);
    await store.getState().load();
    api.respond = () => Promise.resolve(result({ revision: 2 }));

    await store.getState().apply(update("a", "Same"));

    expect(await store.getState().undo()).toBeNull();
  });
});

describe("undo robustness", () => {
  const inverse: Changeset = {
    actor: "local",
    dry_run: false,
    ops: [
      { op: "update_note", note: { guid: "a" }, version: "v2", fields: {} },
    ],
  };

  it("keeps the entry after a network failure so a second undo resends it", async () => {
    const api = fake(snapshot(1));
    const store = createSnapshotStore(api);
    await store.getState().load();
    api.respond = () => Promise.resolve(result({ revision: 2, inverse }));
    await store.getState().apply(update("a", "Real"));

    api.respond = () => Promise.reject(new Error("offline"));
    const failed = await store.getState().undo();
    api.respond = () => Promise.resolve(result({ revision: 3 }));
    const again = await store.getState().undo();

    expect(failed?.ok).toBe(false);
    expect(again?.ok).toBe(true);
  });

  it("runs undos called without await in order, after pending changes", async () => {
    const api = fake(snapshot(1));
    const store = createSnapshotStore(api);
    await store.getState().load();
    let n = 0;
    api.respond = () =>
      Promise.resolve(
        result({
          revision: 2,
          inverse: {
            ...inverse,
            ops: [renameOp(`n${String(++n)}`)],
          },
        }),
      );
    await store.getState().apply(update("a", "One"));
    await store.getState().apply(update("a", "Two"));
    const sent: Changeset[] = [];
    const releases: (() => void)[] = [];
    api.respond = (cs) => {
      sent.push(cs);
      const reply = result({
        revision: 3,
        inverse: { ...inverse, ops: [renameOp("n3")] },
      });
      return new Promise((resolve) => {
        releases.push(() => {
          resolve(reply);
        });
      });
    };

    const pending = store.getState().apply(update("a", "Three"));
    const first = store.getState().undo();
    const second = store.getState().undo();
    await flush();
    expect(sent).toHaveLength(1);
    releases[0]?.();
    await flush();
    await flush();
    expect(sent).toHaveLength(2);
    releases[1]?.();
    await flush();
    await flush();
    releases[2]?.();
    const outcomes = await Promise.all([pending, first, second]);

    expect(outcomes.every((o) => o?.ok)).toBe(true);
    expect(sent.map((cs) => cs.ops[0])).toMatchObject([
      { op: "update_note", fields: { name: "Three" } },
      { fields: { name: "n3" } },
      { fields: { name: "n2" } },
    ]);
  });
});
