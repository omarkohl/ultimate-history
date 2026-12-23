import { useEffect } from "react";
import { useStore } from "zustand";
import { statusStore, summarize } from "./lib/status";
import { snapshotStore } from "./lib/store";

const SHOWN_ERRORS = 20;
const PUBLISH_CHECK_MS = 5000;

export function StatusBar() {
  const revision = useStore(snapshotStore, (s) => s.snapshot?.revision);
  const status = useStore(statusStore, (s) => s.status);
  const running = useStore(statusStore, (s) => s.running);
  const outcome = useStore(statusStore, (s) => s.outcome);
  const failure = useStore(statusStore, (s) => s.failure);
  const readFailure = useStore(statusStore, (s) => s.readFailure);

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

  const errors = [
    ...(status?.files_valid === false ? status.errors : []),
    ...(outcome?.errors ?? []),
  ];

  return (
    <footer aria-label="Status">
      <p role="status">{summarize(status, running)}</p>
      {failure !== null && <p role="alert">{failure}</p>}
      {readFailure !== null && <p role="alert">{readFailure}</p>}
      {errors.length > 0 && (
        <ul>
          {errors.slice(0, SHOWN_ERRORS).map((e, i) => (
            <li key={i}>
              {e.code}: {e.message}
            </li>
          ))}
        </ul>
      )}
      {errors.length > SHOWN_ERRORS && (
        <p>
          and {String(errors.length - SHOWN_ERRORS)} more (GET /api/validate
          lists all)
        </p>
      )}
    </footer>
  );
}
