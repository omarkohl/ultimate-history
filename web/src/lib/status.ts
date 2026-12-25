import { createStore, type StoreApi } from "zustand/vanilla";
import {
  ApiError,
  getStatus,
  postSync,
  type ApiErrorItem,
  type Status,
} from "./api";

export interface StatusClient {
  getStatus: () => Promise<Status>;
  runSync: () => Promise<{ errors: ApiErrorItem[] }>;
}

export const httpStatusClient: StatusClient = {
  getStatus: () => getStatus(),
  runSync: () => postSync(),
};

export interface StatusState {
  status: Status | null;
  running: boolean;
  outcome: { errors: ApiErrorItem[] } | null;
  failure: string | null;
  readFailure: string | null;
  refresh: () => Promise<void>;
  run: () => Promise<void>;
  /** Hides the errors of the last run. */
  dismiss: () => void;
}

function plural(n: number, word: string): string {
  return `${String(n)} ${word}${n === 1 ? "" : "s"}`;
}

export function summarize(status: Status | null, running: boolean): string {
  if (running) {
    return "Syncing...";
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
        ? "All published edits are in the review branch"
        : `Published; ${plural(status.unpublished, "edit")} on the way to the review branch`;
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
    running: false,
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
    run: async () => {
      if (get().running) {
        return;
      }
      set({ running: true, outcome: null, failure: null });
      try {
        const { errors } = await client.runSync();
        set({ outcome: { errors } });
      } catch (e) {
        set({
          failure: `Sync failed: ${
            e instanceof ApiError && e.errors[0]
              ? e.errors[0].message
              : describe(e)
          }`,
        });
      }
      set({ running: false });
      await get().refresh();
    },
  }));
}

export const statusStore = createStatusStore();
