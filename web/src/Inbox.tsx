import { useEffect } from "react";
import { useStore } from "zustand";
import { Dialog } from "./Dialog";
import { Errors } from "./Errors";
import { feedbackStore } from "./lib/feedback";
import { noteHash } from "./lib/route";

export function InboxButton({ onOpen }: { onOpen: () => void }) {
  const count = useStore(feedbackStore, (s) => s.messages.length);
  useEffect(() => {
    void feedbackStore.getState().load();
  }, []);
  return (
    <button type="button" onClick={onOpen}>
      Feedback {count > 0 && <strong>{count}</strong>}
    </button>
  );
}

export function InboxDialog({ onClose }: { onClose: () => void }) {
  const messages = useStore(feedbackStore, (s) => s.messages);
  const error = useStore(feedbackStore, (s) => s.error);
  useEffect(() => {
    void feedbackStore.getState().load();
  }, []);
  return (
    <Dialog title="Feedback of visitors" onClose={onClose}>
      <Errors messages={error === null ? [] : [error]} />
      {messages.length === 0 && error === null && <p>Nothing is open.</p>}
      <ol className="inbox" aria-label="Open messages">
        {messages.map((m) => (
          <li key={m.id}>
            <p>
              <time dateTime={m.at}>{new Date(m.at).toLocaleDateString()}</time>
              {m.note_id !== null && (
                <>
                  {" · "}
                  <a href={noteHash(m.note_id)} onClick={onClose}>
                    {m.note_title}
                  </a>
                </>
              )}
            </p>
            <p className="inbox-text">{m.text}</p>
            <button
              type="button"
              title="Deletes this message"
              onClick={() => {
                void feedbackStore.getState().close(m.id);
              }}
            >
              Done
            </button>
          </li>
        ))}
      </ol>
      <button type="button" onClick={onClose}>
        Close
      </button>
    </Dialog>
  );
}
