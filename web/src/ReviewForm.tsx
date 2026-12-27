import { useState } from "react";
import { Changes } from "./Changes";
import type { DraftChange, Review } from "./lib/api";
import { feedbackStore } from "./lib/feedback";
import { formatDay, messages } from "./lib/messages";
import { Rich } from "./Rich";

interface Props {
  review: Review;
  /** Follows a link to a note. */
  onOpen: () => void;
}

/** Each change needs a decision, so that nobody accepts one by accident. */
export function ReviewForm({ review, onOpen }: Props) {
  const m = messages().inbox;
  const [accepted, setAccepted] = useState<Record<string, boolean>>({});
  const [comment, setComment] = useState("");
  const [busy, setBusy] = useState(false);
  const { changes } = review;
  const yes = changes.filter((c) => accepted[c.key] === true);
  const open = changes.filter((c) => !(c.key in accepted)).length;
  const no = changes.length - yes.length;

  const send = async () => {
    setBusy(true);
    await feedbackStore.getState().decide(
      review,
      yes.map((c) => c.key),
      comment,
    );
    setBusy(false);
  };

  const actions = (change: DraftChange) => (
    <div className="dialog-actions">
      {[true, false].map((accept) => (
        <button
          key={String(accept)}
          type="button"
          aria-pressed={accepted[change.key] === accept}
          disabled={accept && !change.can_keep && change.conflict !== null}
          onClick={() => {
            setAccepted((old) => ({ ...old, [change.key]: accept }));
          }}
        >
          {accept ? m.accept : m.reject}
        </button>
      ))}
    </div>
  );

  return (
    <section className="review" aria-label={m.suggestionOf(review.login)}>
      <p>
        <Rich text={m.suggestion} />{" "}
        <a href={`https://github.com/${review.login}`}>{review.login}</a>,{" "}
        <time dateTime={review.sent_at}>{formatDay(review.sent_at)}</time>
      </p>
      {review.message !== "" && (
        <blockquote className="inbox-text">{review.message}</blockquote>
      )}
      <Changes changes={changes} onOpen={onOpen} actions={actions} />
      <form
        className="feedback-form"
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <label>
          {m.answerTo(review.login)}
          <textarea
            rows={2}
            maxLength={2000}
            value={comment}
            onChange={(e) => {
              setComment(e.target.value);
            }}
          />
        </label>
        <div className="dialog-actions">
          <button type="submit" disabled={busy || open > 0}>
            {open > 0 ? m.decideMore(open) : m.decide(yes.length, no)}
          </button>
        </div>
      </form>
    </section>
  );
}
