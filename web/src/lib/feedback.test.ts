import { describe, expect, it } from "vitest";
import { ApiError, type FeedbackMessage, type Review } from "./api";
import { fieldLabel } from "./editor";
import {
  createFeedbackStore,
  filterMessages,
  mailLink,
  notesOf,
  partsOf,
  readContact,
  saveContact,
  select,
} from "./feedback";

const message = (id: number): FeedbackMessage => ({
  id,
  at: "2027-01-15T08:00:00+00:00",
  note_id: null,
  note_title: "",
  note_type: null,
  field: null,
  contact: "",
  text: `text ${String(id)}`,
});

const refusal = (text: string) =>
  new ApiError(404, [{ op: null, field: "", code: "x", message: text }]);

const NO_REVIEWS = {
  getReviews: () => Promise.resolve([]),
  postReview: () => Promise.resolve(),
};

const review: Review = {
  person: 7,
  login: "guest",
  message: "",
  sent_at: "2027-01-15T08:00:00+00:00",
  version: "v1",
  changes: [],
};

describe("feedback store", () => {
  it("sends a decision about the version that the editor saw", async () => {
    const sent: unknown[] = [];
    let open = [review];
    const store = createFeedbackStore({
      getFeedback: () => Promise.resolve([]),
      deleteFeedback: () => Promise.resolve(),
      getReviews: () => Promise.resolve(open),
      postReview: (person, decision) => {
        sent.push([person, decision]);
        open = [];
        return Promise.resolve();
      },
    });
    await store.getState().load();
    expect(store.getState().reviews).toEqual([review]);
    await store.getState().decide(review, ["a.notes"], "thanks");
    expect(sent).toEqual([
      [7, { version: "v1", accept: ["a.notes"], comment: "thanks" }],
    ]);
    expect(store.getState().reviews).toEqual([]);
  });

  it("shows what is open, without the messages that are closed", async () => {
    let open = [message(1), message(2)];
    const store = createFeedbackStore({
      ...NO_REVIEWS,
      getFeedback: () => Promise.resolve(open),
      deleteFeedback: (ids) => {
        open = open.filter((m) => !ids.includes(m.id));
        return Promise.resolve();
      },
    });
    await store.getState().load();
    expect(store.getState().messages.map((m) => m.id)).toEqual([1, 2]);
    await store.getState().close([1]);
    expect(store.getState().messages.map((m) => m.id)).toEqual([2]);
    expect(store.getState().error).toBeNull();
  });

  it("says why a message cannot be closed and shows what is open now", async () => {
    let open = [message(1)];
    const store = createFeedbackStore({
      ...NO_REVIEWS,
      getFeedback: () => Promise.resolve(open),
      deleteFeedback: () => {
        open = [];
        return Promise.reject(refusal("closed already"));
      },
    });
    await store.getState().load();
    await store.getState().close([1]);
    expect(store.getState()).toMatchObject({
      messages: [],
      error: "closed already",
    });
  });

  it("keeps the messages when the server does not answer", async () => {
    let up = true;
    const store = createFeedbackStore({
      ...NO_REVIEWS,
      getFeedback: () =>
        up
          ? Promise.resolve([message(1)])
          : Promise.reject(new TypeError("Failed to fetch")),
      deleteFeedback: () => Promise.resolve(),
    });
    await store.getState().load();
    up = false;
    await store.getState().load();
    expect(store.getState().messages).toHaveLength(1);
    expect(store.getState().error).toMatch(/does not answer/);
  });
});

describe("what a message is about", () => {
  it("can be each field and each other part of the note", () => {
    expect(partsOf("person").map((p) => fieldLabel(p, "person"))).toEqual([
      "Name",
      "Known for",
      "Birth",
      "Death",
      "Notes",
      "Source & license",
      "Picture",
      "Tags",
      "Relations",
    ]);
    expect(partsOf("qa")).not.toContain("picture");
  });
});

describe("the contact", () => {
  it("is there again for the next message, until it is removed", () => {
    const data = new Map<string, string>();
    const storage = {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => {
        data.set(k, v);
      },
      removeItem: (k: string) => {
        data.delete(k);
      },
    };
    expect(readContact(storage)).toBe("");
    saveContact(storage, " ann@example.org ");
    expect(readContact(storage)).toBe("ann@example.org");
    saveContact(storage, " ");
    expect(data.size).toBe(0);
  });

  it("does no harm when the storage is blocked", () => {
    const blocked = () => {
      throw new Error("blocked");
    };
    const storage = {
      getItem: blocked,
      setItem: blocked,
      removeItem: blocked,
    };
    saveContact(storage, "ann@example.org");
    expect(readContact(storage)).toBe("");
  });

  it("is a link only if it is an e-mail address", () => {
    expect(mailLink("ann@example.org")).toBe("mailto:ann@example.org");
    expect(mailLink("a@b.org?bcc=c@d.org")).toBeNull();
    for (const other of ["@ann", "ann on GitHub", "javascript:x@y.z:1 ", ""]) {
      expect(mailLink(other)).toBeNull();
    }
  });
});

describe("many messages", () => {
  const about = (id: number, note: string, over = {}): FeedbackMessage => ({
    ...message(id),
    note_id: note,
    note_title: `<i>${note}</i>`,
    ...over,
  });
  const all = [
    about(1, "Rome"),
    message(2),
    about(3, "Berlin", { contact: "Ann@example.org" }),
    about(4, "Rome", { text: "wrong year" }),
  ];

  it("filters by note and searches the text, the note and the contact", () => {
    const ids = (note: string, text: string) =>
      filterMessages(all, { note, text }).map((m) => m.id);
    expect(ids("", "")).toEqual([1, 2, 3, 4]);
    expect(ids("Rome", "")).toEqual([1, 4]);
    expect(ids("Rome", "YEAR")).toEqual([4]);
    expect(ids("", "ann@")).toEqual([3]);
    expect(ids("", "berlin")).toEqual([3]);
    expect(notesOf(all)).toEqual([
      { id: "Berlin", title: "Berlin", count: 1 },
      { id: "Rome", title: "Rome", count: 2 },
    ]);
  });

  it("selects one message or the range from the last one", () => {
    const shown = [1, 3, 4, 7];
    const one = select(new Set<number>(), shown, 3, true, null);
    expect([...one]).toEqual([3]);
    expect([...select(one, shown, 7, true, 3)]).toEqual([3, 4, 7]);
    expect([...select(new Set(shown), shown, 1, false, 4)]).toEqual([7]);
    // The last one is hidden by a filter now.
    expect([...select(one, shown, 7, true, 99)]).toEqual([3, 7]);
  });

  it("deletes them with one request", async () => {
    const seen: number[][] = [];
    const store = createFeedbackStore({
      ...NO_REVIEWS,
      getFeedback: () => Promise.resolve([]),
      deleteFeedback: (ids) => {
        seen.push(ids);
        return Promise.resolve();
      },
    });
    expect(await store.getState().close([1, 4])).toBe(true);
    expect(seen).toEqual([[1, 4]]);
  });
});
