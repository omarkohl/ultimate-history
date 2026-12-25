import { useEffect } from "react";
import { useStore } from "zustand";
import { ApiErrorList } from "./AnkiActions";
import { statusStore, summarize } from "./lib/status";
import { snapshotStore } from "./lib/store";

const PUBLISH_CHECK_MS = 5000;

/** Always on the page, so it also keeps the status fresh. */
export function StatusProblems() {
  const revision = useStore(snapshotStore, (s) => s.snapshot?.revision);
  const status = useStore(statusStore, (s) => s.status);
  const running = useStore(statusStore, (s) => s.running);
  const readFailure = useStore(statusStore, (s) => s.readFailure);

  useEffect(() => {
    void statusStore.getState().refresh();
  }, [revision]);

  const publishing = !running && (status?.unpublished ?? 0) > 0;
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
    <>
      {readFailure !== null && <p role="alert">{readFailure}</p>}
      {status?.merge_failed === true && (
        <p role="alert">{summarize(status, false)}</p>
      )}
      {status?.files_valid === false && (
        <div className="data-errors" role="alert">
          <p>{summarize(status, false)}</p>
          <ApiErrorList errors={status.errors} />
        </div>
      )}
    </>
  );
}

export function StatusBar() {
  const status = useStore(statusStore, (s) => s.status);
  const running = useStore(statusStore, (s) => s.running);
  return (
    <footer aria-label="Status">
      <p role="status">{summarize(status, running)}</p>
    </footer>
  );
}
