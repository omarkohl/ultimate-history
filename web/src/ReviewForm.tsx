import { useState } from "react";
import { Changes } from "./Changes";
import type { DraftChange, Review } from "./lib/api";
import { feedbackStore } from "./lib/feedback";

interface Props {
  review: Review;
  /** Follows a link to a note. */
  onOpen: () => void;
}

/** Each change needs a decision, so that nobody accepts one by accident. */
export function ReviewForm({ review, onOpen }: Props) {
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
          {accept ? "Accept" : "Reject"}
        </button>
      ))}
    </div>
  );

  return (
    <section className="review" aria-label={`Suggestion of ${review.login}`}>
      <p>
        <strong>Suggestion</strong> of{" "}
        <a href={`https://github.com/${review.login}`}>{review.login}</a>,{" "}
        <time dateTime={review.sent_at}>
          {new Date(review.sent_at).toLocaleDateString()}
        </time>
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
          Answer to {review.login} (optional)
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
            {open > 0
              ? `Decide ${String(open)} more`
              : `Publish ${String(yes.length)}, reject ${String(no)}`}
          </button>
        </div>
      </form>
    </section>
  );
}
