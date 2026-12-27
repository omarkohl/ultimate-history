import { useEffect } from "react";
import { useStore } from "zustand";
import { draftStore } from "./lib/draft";
import { snapshotStore } from "./lib/store";
import { messages } from "./lib/messages";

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
  const m = messages().draft;
  return (
    <section className="draft-bar" aria-label={m.bar}>
      <span role="status">{count === 0 ? m.decided : m.unsent(count)}</span>
      <button type="button" className="primary" onClick={onOpen}>
        {count === 0 ? m.seeDecision : m.reviewAndSend}
      </button>
    </section>
  );
}
