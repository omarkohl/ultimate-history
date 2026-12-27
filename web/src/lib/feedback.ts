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
import { plainText } from "./text";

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

export interface MessageFilter {
  /** The ID of a note, "" for all. */
  note: string;
  text: string;
}

export function filterMessages(
  all: FeedbackMessage[],
  { note, text }: MessageFilter,
): FeedbackMessage[] {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean);
  return all.filter((m) => {
    const own = [m.text, plainText(m.note_title), m.contact]
      .join("\n")
      .toLowerCase();
    return (
      (note === "" || m.note_id === note) && words.every((w) => own.includes(w))
    );
  });
}

/** The notes that have messages, by name. */
export function notesOf(
  all: FeedbackMessage[],
): { id: string; title: string; count: number }[] {
  const notes = new Map<string, { id: string; title: string; count: number }>();
  for (const { note_id: id, note_title } of all) {
    if (id !== null) {
      const count = (notes.get(id)?.count ?? 0) + 1;
      notes.set(id, { id, title: plainText(note_title), count });
    }
  }
  return [...notes.values()].sort((a, b) => a.title.localeCompare(b.title));
}

/** `from` is the last message that was clicked, for a range with Shift. */
export function select(
  chosen: ReadonlySet<number>,
  shown: number[],
  id: number,
  on: boolean,
  from: number | null,
): Set<number> {
  const at = shown.indexOf(id);
  const start = from === null ? -1 : shown.indexOf(from);
  const range =
    start === -1
      ? [id]
      : shown.slice(Math.min(at, start), Math.max(at, start) + 1);
  const next = new Set(chosen);
  for (const i of range) {
    if (on) {
      next.add(i);
    } else {
      next.delete(i);
    }
  }
  return next;
}

export interface FeedbackClient {
  getFeedback: () => Promise<FeedbackMessage[]>;
  deleteFeedback: (ids: number[]) => Promise<void>;
  getReviews: () => Promise<Review[]>;
  postReview: (person: number, decision: Decision) => Promise<void>;
}

/** What other people sent and no editor closed yet. */
export interface FeedbackState {
  messages: FeedbackMessage[];
  reviews: Review[];
  error: string | null;
  load: () => Promise<void>;
  /** False when the server refused; `error` has the reason. */
  close: (ids: number[]) => Promise<boolean>;
  /** Publishes the accepted changes of a draft and rejects the others. */
  decide: (
    review: Review,
    accept: string[],
    comment: string,
  ) => Promise<boolean>;
}

export function reasonOf(e: unknown): string {
  return e instanceof ApiError && e.errors.length > 0
    ? e.errors.map((x) => x.message).join("; ")
    : messages().feedback.noAnswer;
}

export function createFeedbackStore(
  client: FeedbackClient = {
    getFeedback: () => getFeedback(),
    deleteFeedback: (ids) => deleteFeedback(ids),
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
      return refusal === null;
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
      close: (ids) => act(() => client.deleteFeedback(ids)),
      decide: ({ person, version }, accept, comment) =>
        act(() => client.postReview(person, { version, accept, comment })),
    };
  });
}

export const feedbackStore = createFeedbackStore();
