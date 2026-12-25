import { createStore, type StoreApi } from "zustand/vanilla";
import {
  ApiError,
  deleteFeedback,
  getFeedback,
  type FeedbackMessage,
} from "./api";

export interface FeedbackClient {
  getFeedback: () => Promise<FeedbackMessage[]>;
  deleteFeedback: (id: number) => Promise<void>;
}

/** What visitors sent and no editor closed yet. */
export interface FeedbackState {
  messages: FeedbackMessage[];
  error: string | null;
  load: () => Promise<void>;
  close: (id: number) => Promise<void>;
}

export function reasonOf(e: unknown): string {
  return e instanceof ApiError && e.errors.length > 0
    ? e.errors.map((x) => x.message).join("; ")
    : "The server does not answer. Try again later.";
}

export function createFeedbackStore(
  client: FeedbackClient = {
    getFeedback: () => getFeedback(),
    deleteFeedback: (id) => deleteFeedback(id),
  },
): StoreApi<FeedbackState> {
  return createStore<FeedbackState>((set, get) => ({
    messages: [],
    error: null,
    load: async () => {
      try {
        set({ messages: await client.getFeedback(), error: null });
      } catch (e) {
        set({ error: reasonOf(e) });
      }
    },
    close: async (id) => {
      try {
        await client.deleteFeedback(id);
      } catch (e) {
        await get().load();
        set({ error: reasonOf(e) });
        return;
      }
      await get().load();
    },
  }));
}

export const feedbackStore = createFeedbackStore();
