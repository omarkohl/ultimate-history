import type { Session } from "./lib/api";
import { sessionStore } from "./lib/session";

export function Account({ session }: { session: Session }) {
  if (session.user === null) {
    return session.can_login ? (
      <a className="account" href="/auth/login">
        Sign in with GitHub to edit
      </a>
    ) : null;
  }
  return (
    <div className="account">
      {session.user}
      {!session.can_edit && " (read only)"}{" "}
      <button
        type="button"
        onClick={() => {
          void sessionStore.getState().logout();
        }}
      >
        Sign out
      </button>
    </div>
  );
}
