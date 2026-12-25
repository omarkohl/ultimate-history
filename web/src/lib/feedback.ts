import { createStore, type StoreApi } from "zustand/vanilla";
import {
  ApiError,
  deleteFeedback,
  getFeedback,
  getReviews,
  postReview,
  type Decision,
  type FeedbackMessage,
  type Review,
} from "./api";

export interface FeedbackClient {
  getFeedback: () => Promise<FeedbackMessage[]>;
  deleteFeedback: (id: number) => Promise<void>;
  getReviews: () => Promise<Review[]>;
  postReview: (person: number, decision: Decision) => Promise<void>;
}

/** What other people sent and no editor closed yet. */
export interface FeedbackState {
  messages: FeedbackMessage[];
  reviews: Review[];
  error: string | null;
  load: () => Promise<void>;
  close: (id: number) => Promise<void>;
  /** Publishes the accepted changes of a draft and rejects the others. */
  decide: (review: Review, accept: string[], comment: string) => Promise<void>;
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
    getReviews: () => getReviews(),
    postReview: (person, decision) => postReview(person, decision),
  },
): StoreApi<FeedbackState> {
  return createStore<FeedbackState>((set, get) => {
    async function act(send: () => Promise<void>) {
      let refusal: string | null = null;
      try {
        await send();
      } catch (e) {
        refusal = reasonOf(e);
      }
      await get().load();
      if (refusal !== null) {
        set({ error: refusal });
      }
    }
    return {
      messages: [],
      reviews: [],
      error: null,
      load: async () => {
        try {
          const [messages, reviews] = await Promise.all([
            client.getFeedback(),
            client.getReviews(),
          ]);
          set({ messages, reviews, error: null });
        } catch (e) {
          set({ error: reasonOf(e) });
        }
      },
      close: (id) => act(() => client.deleteFeedback(id)),
      decide: ({ person, version }, accept, comment) =>
        act(() => client.postReview(person, { version, accept, comment })),
    };
  });
}

export const feedbackStore = createFeedbackStore();
