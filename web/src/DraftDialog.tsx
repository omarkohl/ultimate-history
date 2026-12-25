import { useEffect, useState } from "react";
import { useStore } from "zustand";
import { Changes } from "./Changes";
import { Dialog } from "./Dialog";
import { Errors } from "./Errors";
import type { DraftChange } from "./lib/api";
import { draftStore } from "./lib/draft";
import { statusStore, summarize } from "./lib/status";
import { snapshotStore } from "./lib/store";

export function DraftButton({ onOpen }: { onOpen: () => void }) {
  const draft = useStore(draftStore, (s) => s.draft);
  const count = draft?.changes.length ?? 0;
  const news =
    draft?.sent_at != null
      ? "in review"
      : draft?.outcome
        ? "reviewed"
        : count > 0 && String(count);
  const revision = useStore(snapshotStore, (s) => s.snapshot?.revision);
  useEffect(() => {
    void draftStore.getState().load();
  }, [revision]);
  return (
    <button
      type="button"
      className={count > 0 ? "primary" : undefined}
      title="Your changes that are not published"
      onClick={onOpen}
    >
      Draft {news !== false && <strong>{news}</strong>}
    </button>
  );
}

interface Props {
  /** Others send their draft to the editors. */
  canPublish: boolean;
  onClose: () => void;
}

export function DraftDialog({ canPublish, onClose }: Props) {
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
            Keep mine
          </button>
        )}
        <button
          type="button"
          disabled={busy}
          onClick={() => void act("discard", { keys: [change.key] })}
        >
          {change.conflict === null ? "Discard" : "Discard mine"}
        </button>
      </div>
    );

  return (
    <Dialog title="Your draft" onClose={onClose}>
      {outcome && (
        <section className="review" aria-label="Decision of the editors">
          <p>
            <strong>Reviewed:</strong> {outcome.accepted} published,{" "}
            {outcome.rejected.length} not accepted. Thank you!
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
            OK
          </button>
        </section>
      )}
      {changes.length === 0 ? (
        <p role="status">
          {done
            ? "Published. Everybody can see your changes now."
            : `There are no changes. What you edit is saved here, and only you can see it until you ${canPublish ? "publish it" : "send it to the editors"}.`}
        </p>
      ) : (
        <>
          <p role="status">
            {sent
              ? "The editors have your changes now. You see their decision here. To edit more, take the draft back."
              : "Only you can see these changes."}
          </p>
          <Changes changes={changes} onOpen={onClose} actions={actions} />
        </>
      )}
      {canPublish && <p className="hint">{summarize(status, false)}</p>}
      {conflicts > 0 && !sent && (
        <p className="conflict" role="status">
          Somebody else changed the same. Decide each conflict first.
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
            What did you change, and why?{" "}
            {canPublish ? "(optional)" : "A source helps the editors."}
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
              {sent ? "Take back" : canPublish ? "Publish" : "Send for review"}
            </button>
          )}
          <button type="button" onClick={onClose}>
            Close
          </button>
        </div>
      </form>
    </Dialog>
  );
}
