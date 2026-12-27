import { useEffect } from "react";
import { useStore } from "zustand";
import { draftStore } from "./lib/draft";
import { snapshotStore } from "./lib/store";

interface Props {
  /** Editors know what a draft is and see its number in the header. */
  canPublish: boolean;
  onOpen: () => void;
}

/** Without it, contributors think that a saved change is already sent. */
export function DraftBar({ canPublish, onOpen }: Props) {
  const draft = useStore(draftStore, (s) => s.draft);
  const revision = useStore(snapshotStore, (s) => s.snapshot?.revision);
  useEffect(() => {
    void draftStore.getState().load();
  }, [revision]);
  const count = draft?.changes.length ?? 0;
  if (canPublish || draft === null || draft.sent_at !== null) {
    return null;
  }
  if (count === 0 && draft.outcome === null) {
    return null;
  }
  return (
    <section className="draft-bar" aria-label="Your changes">
      <span role="status">
        {count === 0
          ? "The editors looked at your changes."
          : `You have ${String(count)} ${count === 1 ? "change" : "changes"} that only you can see.`}
      </span>
      <button type="button" className="primary" onClick={onOpen}>
        {count === 0 ? "See the decision" : "Review and send"}
      </button>
    </section>
  );
}
