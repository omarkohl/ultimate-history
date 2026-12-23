import { useEffect } from "react";
import { useStore } from "zustand";
import { snapshotStore } from "./lib/store";

export function App() {
  const status = useStore(snapshotStore, (s) => s.status);
  const error = useStore(snapshotStore, (s) => s.error);
  const revision = useStore(snapshotStore, (s) => s.snapshot?.revision);
  const noteCount = useStore(snapshotStore, (s) => s.snapshot?.notes.length);

  useEffect(() => {
    const { load, startLive } = snapshotStore.getState();
    void load();
    return startLive();
  }, []);

  return (
    <main>
      <h1>Ultimate History</h1>
      {error !== null && (
        <p role="alert">
          {error}{" "}
          <button
            type="button"
            onClick={() => {
              void snapshotStore.getState().load();
            }}
          >
            Retry
          </button>
        </p>
      )}
      {status === "ready" && (
        <p>
          Revision {revision}, {noteCount} notes
        </p>
      )}
      {(status === "idle" || status === "loading") && <p>Loading...</p>}
    </main>
  );
}
