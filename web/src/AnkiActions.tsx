import type { ReactNode } from "react";
import { useStore } from "zustand";
import type { ApiErrorItem } from "./lib/api";
import { statusStore, summarize } from "./lib/status";

const SHOWN_ERRORS = 20;

export function ApiErrorList({ errors }: { errors: ApiErrorItem[] }) {
  const more = errors.length - SHOWN_ERRORS;
  return (
    <>
      <ul>
        {errors.slice(0, SHOWN_ERRORS).map((e, i) => (
          <li key={i}>
            {e.code}: {e.message}
          </li>
        ))}
      </ul>
      {more > 0 && <p>and {String(more)} more (GET /api/validate lists all)</p>}
    </>
  );
}

export function AnkiErrors() {
  const outcome = useStore(statusStore, (s) => s.outcome);
  const failure = useStore(statusStore, (s) => s.failure);
  const errors = outcome?.errors ?? [];
  if (failure === null && errors.length === 0) {
    return null;
  }
  return (
    <div className="anki-errors">
      <div role="alert">
        <p>{failure ?? "Done, but the data has errors:"}</p>
        {errors.length > 0 && <ApiErrorList errors={errors} />}
      </div>
      <button
        type="button"
        onClick={() => {
          statusStore.getState().dismiss();
        }}
      >
        Close
      </button>
    </div>
  );
}

export function AnkiActions({ children }: { children?: ReactNode }) {
  const status = useStore(statusStore, (s) => s.status);
  const running = useStore(statusStore, (s) => s.running);
  return (
    <div className="anki-actions" role="group" aria-label="Anki">
      <button
        type="button"
        aria-disabled={running}
        title={summarize(status, running)}
        onClick={() => {
          void statusStore.getState().run();
        }}
      >
        {running ? "Syncing..." : "Sync"}
      </button>
      {children}
    </div>
  );
}
