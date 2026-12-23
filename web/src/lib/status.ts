import { createStore, type StoreApi } from "zustand/vanilla";
import {
  ApiError,
  getStatus,
  postSync,
  type ApiErrorItem,
  type Status,
} from "./api";

export type SyncKind = "sync" | "import-anki";

export interface StatusClient {
  getStatus: () => Promise<Status>;
  runSync: (kind: SyncKind) => Promise<{ errors: ApiErrorItem[] }>;
}

export const httpStatusClient: StatusClient = {
  getStatus: () => getStatus(),
  runSync: (kind) => postSync(kind),
};

export interface StatusState {
  status: Status | null;
  running: SyncKind | null;
  outcome: { kind: SyncKind; errors: ApiErrorItem[] } | null;
  failure: string | null;
  readFailure: string | null;
  refresh: () => Promise<void>;
  run: (kind: SyncKind) => Promise<void>;
  /** Hides the errors of the last run. */
  dismiss: () => void;
}

function plural(n: number, word: string): string {
  return `${String(n)} ${word}${n === 1 ? "" : "s"}`;
}

export function summarize(
  status: Status | null,
  running: SyncKind | null,
): string {
  if (running !== null) {
    return running === "sync" ? "Syncing..." : "Importing Anki edits...";
  }
  if (status === null) {
    return "";
  }
  if (!status.files_valid) {
    return `Data files are invalid (${plural(status.errors.length, "error")}); writes are refused`;
  }
  if (status.unpublished != null) {
    const waiting =
      status.unpublished === 0
        ? "All edits are in the review branch"
        : `Saved; ${plural(status.unpublished, "edit")} on the way to the review branch`;
    return status.merge_failed
      ? `${waiting}. The latest main version could not be merged: see the server log`
      : waiting;
  }
  const last = status.last_sync;
  if (last === null) {
    return "No sync yet";
  }
  const time = new Date(last.at).toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
  const result = last.ok
    ? "no validation errors"
    : last.error_count > 0
      ? plural(last.error_count, "validation error")
      : last.message;
  return `Last sync ${time}: ${result}`;
}

function describe(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

export function createStatusStore(
  client: StatusClient = httpStatusClient,
): StoreApi<StatusState> {
  return createStore<StatusState>((set, get) => ({
    status: null,
    running: null,
    outcome: null,
    failure: null,
    readFailure: null,
    dismiss: () => {
      set({ outcome: null, failure: null });
    },
    refresh: async () => {
      try {
        set({ status: await client.getStatus(), readFailure: null });
      } catch (e) {
        set({ readFailure: `Could not read the status: ${describe(e)}` });
      }
    },
    run: async (kind) => {
      if (get().running !== null) {
        return;
      }
      set({ running: kind, outcome: null, failure: null });
      try {
        const { errors } = await client.runSync(kind);
        set({ outcome: { kind, errors } });
      } catch (e) {
        set({
          failure: `${kind === "sync" ? "Sync" : "Import"} failed: ${
            e instanceof ApiError && e.errors[0]
              ? e.errors[0].message
              : describe(e)
          }`,
        });
      }
      set({ running: null });
      await get().refresh();
    },
  }));
}

export const statusStore = createStatusStore();
