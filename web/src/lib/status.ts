import { createStore, type StoreApi } from "zustand/vanilla";
import {
  ApiError,
  getStatus,
  postSync,
  type ApiErrorItem,
  type Status,
} from "./api";
import { formatTime, messages } from "./messages";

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

export function summarize(status: Status | null, running: boolean): string {
  const m = messages().sync;
  if (running) {
    return m.syncing;
  }
  if (status === null) {
    return "";
  }
  if (!status.files_valid) {
    return m.invalid(status.errors.length);
  }
  if (status.unpublished != null) {
    const waiting =
      status.unpublished === 0
        ? m.allPublished
        : m.onTheWay(status.unpublished);
    return status.merge_failed ? `${waiting}. ${m.mergeFailed}` : waiting;
  }
  const last = status.last_sync;
  if (last === null) {
    return m.never;
  }
  const result = last.ok
    ? m.noErrors
    : last.error_count > 0
      ? m.errors(last.error_count)
      : last.message;
  return m.last(formatTime(last.at), result);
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
        set({ readFailure: messages().sync.statusFailed(describe(e)) });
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
          failure: messages().sync.failed(
            e instanceof ApiError && e.errors[0]
              ? e.errors[0].message
              : describe(e),
          ),
        });
      }
      set({ running: false });
      await get().refresh();
    },
  }));
}

export const statusStore = createStatusStore();
