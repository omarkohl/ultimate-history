import { useEffect, useState } from "react";
import { useStore } from "zustand";
import { Changes } from "./Changes";
import { Dialog } from "./Dialog";
import { Errors } from "./Errors";
import type { DraftChange } from "./lib/api";
import { draftStore } from "./lib/draft";
import { statusStore, summarize } from "./lib/status";
import { messages } from "./lib/messages";
import { Rich } from "./Rich";

export function DraftButton({ onOpen }: { onOpen: () => void }) {
  const draft = useStore(draftStore, (s) => s.draft);
  const count = draft?.changes.length ?? 0;
  const m = messages().draft;
  const news =
    draft?.sent_at != null
      ? m.inReview
      : draft?.outcome
        ? m.reviewed
        : count > 0 && String(count);
  return (
    <button
      type="button"
      className={count > 0 ? "primary" : undefined}
      title={m.buttonTitle}
      onClick={onOpen}
    >
      {m.draft} {news !== false && <strong>{news}</strong>}
    </button>
  );
}

interface Props {
  /** Others send their draft to the editors. */
  canPublish: boolean;
  onClose: () => void;
}

export function DraftDialog({ canPublish, onClose }: Props) {
  const m = messages().draft;
  const { draft, error, busy, act } = useStore(draftStore);
  const status = useStore(statusStore, (s) => s.status);
  const [message, setMessage] = useState("");
  const [done, setDone] = useState(false);
  useEffect(() => {
    void draftStore.getState().load();
  }, []);
  const changes = draft?.changes ?? [];
  const conflicts = changes.filter((c) => c.conflict !== null).length;

  const sent = draft?.sent_at != null;
  const outcome = draft?.outcome ?? null;

  const finish = async () => {
    if (sent) {
      await act("take-back", null);
    } else if (await act(canPublish ? "publish" : "send", { message })) {
      setDone(canPublish);
      setMessage("");
    }
  };

  const actions = (change: DraftChange) =>
    !sent && (
      <div className="dialog-actions">
        {change.conflict !== null && change.can_keep && (
          <button
            type="button"
            disabled={busy}
            onClick={() => void act("keep", { keys: [change.key] })}
          >
            {m.keepMine}
          </button>
        )}
        <button
          type="button"
          disabled={busy}
          onClick={() => void act("discard", { keys: [change.key] })}
        >
          {change.conflict === null ? m.discard : m.discardMine}
        </button>
      </div>
    );

  return (
    <Dialog title={m.title} onClose={onClose}>
      {outcome && (
        <section className="review" aria-label={m.decision}>
          <p>
            <Rich text={m.outcome(outcome.accepted, outcome.rejected.length)} />
          </p>
          {outcome.rejected.length > 0 && (
            <ul>
              {outcome.rejected.map((label) => (
                <li key={label}>{label}</li>
              ))}
            </ul>
          )}
          {outcome.comment !== "" && (
            <blockquote className="inbox-text">{outcome.comment}</blockquote>
          )}
          <button
            type="button"
            disabled={busy}
            onClick={() => void act("dismiss", null)}
          >
            {m.ok}
          </button>
        </section>
      )}
      {changes.length === 0 ? (
        <p role="status">
          {done ? m.published : canPublish ? m.noneEditor : m.noneGuest}
        </p>
      ) : (
        <>
          <p role="status">{sent ? m.sent : m.onlyYou}</p>
          <Changes changes={changes} onOpen={onClose} actions={actions} />
        </>
      )}
      {canPublish && <p className="hint">{summarize(status, false)}</p>}
      {conflicts > 0 && !sent && (
        <p className="conflict" role="status">
          {m.conflicts}
        </p>
      )}
      <Errors messages={error === null ? [] : [error]} />
      <form
        className="feedback-form"
        onSubmit={(e) => {
          e.preventDefault();
          void finish();
        }}
      >
        {changes.length > 0 && !sent && (
          <label>
            {m.why} {canPublish ? m.optional : m.source}
            <input
              type="text"
              maxLength={200}
              value={message}
              onChange={(e) => {
                setMessage(e.target.value);
              }}
            />
          </label>
        )}
        <div className="dialog-actions">
          {changes.length > 0 && (
            <button type="submit" disabled={busy || (conflicts > 0 && !sent)}>
              {sent ? m.takeBack : canPublish ? m.publish : m.send}
            </button>
          )}
          <button type="button" onClick={onClose}>
            {messages().close}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
