import { useEffect } from "react";
import { useStore } from "zustand";
import { Dialog } from "./Dialog";
import { Errors } from "./Errors";
import { fieldLabel } from "./lib/editor";
import { feedbackStore } from "./lib/feedback";
import { noteHash } from "./lib/route";
import { MailAddress } from "./Privacy";
import { ReviewForm } from "./ReviewForm";
import { formatDay, messages } from "./lib/messages";

export function InboxButton({ onOpen }: { onOpen: () => void }) {
  const { button } = messages().inbox;
  const count = useStore(
    feedbackStore,
    (s) => s.messages.length + s.reviews.length,
  );
  useEffect(() => {
    void feedbackStore.getState().load();
  }, []);
  return (
    <button type="button" onClick={onOpen}>
      {button} {count > 0 && <strong>{count}</strong>}
    </button>
  );
}

export function InboxDialog({ onClose }: { onClose: () => void }) {
  const texts = messages().inbox;
  const { messages: open, reviews, error } = useStore(feedbackStore);
  useEffect(() => {
    void feedbackStore.getState().load();
  }, []);
  return (
    <Dialog title={texts.title} onClose={onClose}>
      <Errors messages={error === null ? [] : [error]} />
      {open.length + reviews.length === 0 && error === null && (
        <p>{texts.none}</p>
      )}
      {reviews.map((review) => (
        <ReviewForm
          key={`${String(review.person)} ${review.version}`}
          review={review}
          onOpen={onClose}
        />
      ))}
      <ol className="inbox" aria-label={texts.open}>
        {open.map((m) => (
          <li key={m.id}>
            <p>
              <time dateTime={m.at}>{formatDay(m.at)}</time>
              {m.note_id !== null && (
                <>
                  {" · "}
                  <a href={noteHash(m.note_id)} onClick={onClose}>
                    {m.note_title}
                    {m.field !== null &&
                      m.note_type !== null &&
                      `, ${fieldLabel(m.field, m.note_type)}`}
                  </a>
                </>
              )}
            </p>
            <p className="inbox-text">{m.text}</p>
            {m.contact !== "" && (
              <p>
                {texts.contact} <MailAddress address={m.contact} />
              </p>
            )}
            <button
              type="button"
              title={texts.doneTitle}
              onClick={() => {
                void feedbackStore.getState().close(m.id);
              }}
            >
              {texts.done}
            </button>
          </li>
        ))}
      </ol>
      <button type="button" onClick={onClose}>
        {messages().close}
      </button>
    </Dialog>
  );
}
