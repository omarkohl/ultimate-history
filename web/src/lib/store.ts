import { createStore, type StoreApi } from "zustand/vanilla";
import {
  ApiError,
  getSnapshot,
  postChangeset,
  subscribeRevisions,
  type ApiErrorItem,
  type Changeset,
  type ChangesetResult,
  type Note,
  type NoteType,
  type Snapshot,
} from "./api";
import { predict } from "./optimistic";

export interface Client {
  getSnapshot: () => Promise<Snapshot>;
  postChangeset: (changeset: Changeset) => Promise<ChangesetResult>;
  subscribe: (
    onRevision: (revision: number) => void,
    onConnection: (up: boolean) => void,
  ) => () => void;
}

export const httpClient: Client = {
  getSnapshot: () => getSnapshot(),
  postChangeset: (changeset) => postChangeset(changeset),
  subscribe: (onRevision, onConnection) =>
    subscribeRevisions(onRevision, onConnection),
};

export type ApplyOutcome =
  { ok: true; result: ChangesetResult } | { ok: false; errors: ApiErrorItem[] };

export interface SnapshotState {
  status: "idle" | "loading" | "ready" | "error";
  error: string | null;
  live: boolean;
  snapshot: Snapshot | null;
  byId: Map<string, Note>;
  byGuid: Map<string, Note>;
  byType: Record<NoteType, Note[]>;
  load: () => Promise<void>;
  apply: (
    changeset: Changeset,
    options?: { early?: boolean },
  ) => Promise<ApplyOutcome>;
  submit: (send: () => Promise<ChangesetResult>) => Promise<ApplyOutcome>;
  /** Applies the inverse of the last change; null when there is none. */
  undo: () => Promise<ApplyOutcome | null>;
  startLive: () => () => void;
}

const LOST = "Lost connection to the server; retrying.";

const NOTE_TYPES: NoteType[] = ["person", "event", "qa", "cloze", "period"];

function indexes(snapshot: Snapshot | null) {
  const notes = snapshot?.notes ?? [];
  return {
    snapshot,
    byId: new Map(notes.map((n) => [n.id, n])),
    byGuid: new Map(notes.map((n) => [n.guid, n])),
    byType: Object.fromEntries(
      NOTE_TYPES.map((t) => [t, notes.filter((n) => n.type === t)]),
    ) as Record<NoteType, Note[]>,
  };
}

function describe(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

export function createSnapshotStore(
  client: Client = httpClient,
): StoreApi<SnapshotState> {
  let inFlight: Promise<void> | null = null;
  const pending = { again: false };
  let latestSeen = 0;
  let server: Snapshot | null = null;
  let queue: {
    id: number;
    changeset: Changeset;
    versions?: Record<string, string>;
  }[] = [];
  let nextId = 0;
  const undoStack: Changeset[] = [];
  const active = new Set<Promise<unknown>>();
  let undoChain: Promise<unknown> = Promise.resolve();

  return createStore<SnapshotState>((set) => {
    const revision = () => server?.revision ?? -1;

    function show() {
      const predicted =
        server &&
        queue.reduce(
          (snap, q) =>
            q.changeset.dry_run ? snap : q.changeset.ops.reduce(predict, snap),
          server,
        );
      const versions: Record<string, string> = {};
      for (const q of queue) {
        Object.assign(versions, q.versions);
      }
      const shown = predicted && {
        ...predicted,
        notes: predicted.notes.map((n) =>
          n.guid in versions
            ? { ...n, version: versions[n.guid] ?? n.version }
            : n,
        ),
      };
      set(indexes(shown));
    }

    async function fetchOnce(): Promise<void> {
      if (server === null) {
        set({ status: "loading" });
      }
      try {
        const fresh = await client.getSnapshot();
        latestSeen = Math.max(latestSeen, fresh.revision);
        if (fresh.boot !== server?.boot || fresh.revision >= revision()) {
          server = fresh;
          show();
          set({ status: "ready", error: null });
        }
      } catch (e) {
        set({
          error: `Could not load data: ${describe(e)}`,
          status: server ? "ready" : "error",
        });
      }
    }

    const repeat = () => pending.again && latestSeen > revision();

    async function run(): Promise<void> {
      do {
        pending.again = false;
        await fetchOnce();
      } while (repeat());
      inFlight = null;
    }

    function load(): Promise<void> {
      inFlight ??= run();
      return inFlight;
    }

    function announced(n: number): void {
      latestSeen = Math.max(latestSeen, n);
      if (n <= revision()) {
        return;
      }
      pending.again = true;
      void load();
    }

    function connection(up: boolean): void {
      if (up) {
        set({ live: true });
        void load();
      } else {
        set({ live: false, error: LOST });
      }
    }

    function submit(
      send: () => Promise<ChangesetResult>,
      dryRun: boolean,
      record = true,
      refetched?: (done: Promise<void>, result: ChangesetResult) => void,
    ): Promise<ApplyOutcome> {
      const promise = submitNow(send, dryRun, record, refetched);
      active.add(promise);
      void promise.finally(() => active.delete(promise));
      return promise;
    }

    async function submitNow(
      send: () => Promise<ChangesetResult>,
      dryRun: boolean,
      record = true,
      refetched?: (done: Promise<void>, result: ChangesetResult) => void,
    ): Promise<ApplyOutcome> {
      try {
        const result = await send();
        latestSeen = Math.max(latestSeen, result.revision);
        if (!dryRun) {
          if (record && result.inverse.ops.length > 0) {
            undoStack.push(result.inverse);
          }
          pending.again = true;
          const done = load();
          if (refetched) {
            refetched(done, result);
          } else {
            await done;
          }
        }
        return { ok: true, result };
      } catch (e) {
        const errors =
          e instanceof ApiError && e.errors.length > 0
            ? e.errors
            : [
                {
                  op: null,
                  field: "",
                  code: e instanceof ApiError ? "http" : "network",
                  message: describe(e),
                },
              ];
        return { ok: false, errors };
      }
    }

    return {
      status: "idle",
      error: null,
      live: true,
      ...indexes(null),
      load,
      startLive: () => client.subscribe(announced, connection),
      apply: async (changeset, options) => {
        const entry: (typeof queue)[number] = { id: nextId++, changeset };
        queue.push(entry);
        show();
        const forget = () => {
          queue = queue.filter((q) => q.id !== entry.id);
          show();
        };
        const deferred = { later: false };
        try {
          return await submit(
            () => client.postChangeset(changeset),
            changeset.dry_run,
            true,
            options?.early
              ? (done, result) => {
                  deferred.later = true;
                  entry.versions = result.versions;
                  show();
                  void done.then(forget);
                }
              : undefined,
          );
        } finally {
          if (!deferred.later) {
            forget();
          }
        }
      },
      submit: (send) => submit(send, false),
      undo: () => {
        const next = undoChain.then(async () => {
          await Promise.allSettled([...active]);
          const inverse = undoStack.pop();
          if (!inverse) {
            return null;
          }
          const outcome = await submit(
            () => client.postChangeset(inverse),
            false,
            false,
          );
          const transient =
            !outcome.ok &&
            outcome.errors.every((e) => ["network", "http"].includes(e.code));
          if (transient) {
            undoStack.push(inverse);
          }
          return outcome;
        });
        undoChain = next;
        return next;
      },
    };
  });
}

export const snapshotStore = createSnapshotStore();
