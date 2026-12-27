import { createStore, type StoreApi } from "zustand/vanilla";
import {
  ApiError,
  deleteFeedback,
  getFeedback,
  getReviews,
  postReview,
  type Decision,
  type FeedbackMessage,
  type NoteType,
  type Review,
} from "./api";
import { editFields } from "./editor";
import { isCard } from "./filter";
import { messages } from "./messages";

const CONTACT_KEY = "uh-contact";

/** The fields and the other parts of a note that a message can be about. */
export function partsOf(type: NoteType): string[] {
  const picture = isCard(type) ? [] : ["picture"];
  return [...editFields(type), ...picture, "tags", "relations"];
}

export function readContact(storage: Pick<Storage, "getItem">): string {
  try {
    return storage.getItem(CONTACT_KEY) ?? "";
  } catch {
    return "";
  }
}

export function saveContact(
  storage: Pick<Storage, "setItem" | "removeItem">,
  contact: string,
): void {
  try {
    if (contact.trim() === "") {
      storage.removeItem(CONTACT_KEY);
    } else {
      storage.setItem(CONTACT_KEY, contact.trim());
    }
  } catch {
    // A blocked storage only means to type it again.
  }
}

/** Anybody can write anything as the contact, so only a plain address is a link. */
export function mailLink(contact: string): string | null {
  return /^[\w.+-]+@[\w-]+(\.[\w-]+)+$/.test(contact)
    ? `mailto:${contact}`
    : null;
}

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
    : messages().feedback.noAnswer;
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
