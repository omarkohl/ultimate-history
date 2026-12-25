import { describe, expect, it } from "vitest";
import { ApiError, type FeedbackMessage, type Review } from "./api";
import { createFeedbackStore } from "./feedback";

const message = (id: number): FeedbackMessage => ({
  id,
  at: "2027-01-15T08:00:00+00:00",
  note_id: null,
  note_title: "",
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
      deleteFeedback: (id) => {
        open = open.filter((m) => m.id !== id);
        return Promise.resolve();
      },
    });
    await store.getState().load();
    expect(store.getState().messages.map((m) => m.id)).toEqual([1, 2]);
    await store.getState().close(1);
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
    await store.getState().close(1);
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
