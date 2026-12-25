import { useEffect } from "react";
import { useStore } from "zustand";
import { ApiErrorList } from "./AnkiActions";
import { statusStore, summarize } from "./lib/status";
import { snapshotStore } from "./lib/store";

const PUBLISH_CHECK_MS = 5000;

export function StatusBar() {
  const revision = useStore(snapshotStore, (s) => s.snapshot?.revision);
  const status = useStore(statusStore, (s) => s.status);
  const running = useStore(statusStore, (s) => s.running);

  useEffect(() => {
    void statusStore.getState().refresh();
  }, [revision]);

  const publishing = running === null && (status?.unpublished ?? 0) > 0;
  useEffect(() => {
    if (!publishing) {
      return;
    }
    const timer = setInterval(() => {
      void statusStore.getState().refresh();
    }, PUBLISH_CHECK_MS);
    return () => {
      clearInterval(timer);
    };
  }, [publishing]);

  return (
    <footer aria-label="Status">
      <p role="status">{summarize(status, running)}</p>
    </footer>
  );
}

/** Not in the footer: nobody would see them there. */
export function StatusProblems() {
  const status = useStore(statusStore, (s) => s.status);
  const readFailure = useStore(statusStore, (s) => s.readFailure);
  return (
    <>
      {readFailure !== null && <p role="alert">{readFailure}</p>}
      {status?.merge_failed === true && (
        <p role="alert">{summarize(status, null)}</p>
      )}
      {status?.files_valid === false && (
        <div className="data-errors" role="alert">
          <p>{summarize(status, null)}</p>
          <ApiErrorList errors={status.errors} />
        </div>
      )}
    </>
  );
}
