import { useEffect, useState } from "react";
import { useStore } from "zustand";
import { Changes } from "./Changes";
import { Dialog } from "./Dialog";
import { Errors } from "./Errors";
import type { DraftChange } from "./lib/api";
import { draftStore } from "./lib/draft";
import { snapshotStore } from "./lib/store";

export function DraftButton({ onOpen }: { onOpen: () => void }) {
  const count = useStore(draftStore, (s) => s.draft?.changes.length ?? 0);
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
      Draft {count > 0 && <strong>{count}</strong>}
    </button>
  );
}

export function DraftDialog({ onClose }: { onClose: () => void }) {
  const { draft, error, busy, act } = useStore(draftStore);
  const [message, setMessage] = useState("");
  const [done, setDone] = useState(false);
  useEffect(() => {
    void draftStore.getState().load();
  }, []);
  const changes = draft?.changes ?? [];
  const conflicts = changes.filter((c) => c.conflict !== null).length;

  const publish = async () => {
    if (await act("publish", { message })) {
      setDone(true);
    }
  };

  const actions = (change: DraftChange) => (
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
      {changes.length === 0 ? (
        <p role="status">
          {done
            ? "Published. Everybody can see your changes now."
            : "There are no changes. What you edit is saved here, and only you can see it until you publish it."}
        </p>
      ) : (
        <>
          <p>Only you can see these changes.</p>
          <Changes changes={changes} onOpen={onClose} actions={actions} />
        </>
      )}
      {conflicts > 0 && (
        <p className="conflict" role="status">
          Somebody else changed the same. Decide each conflict, then publish.
        </p>
      )}
      <Errors messages={error === null ? [] : [error]} />
      <form
        className="feedback-form"
        onSubmit={(e) => {
          e.preventDefault();
          void publish();
        }}
      >
        {changes.length > 0 && (
          <label>
            What did you change, and why? (optional)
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
            <button type="submit" disabled={busy || conflicts > 0}>
              Publish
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
