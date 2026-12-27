import type { Session } from "./lib/api";
import { sessionStore } from "./lib/session";
import { messages } from "./lib/messages";

export function Account({ session }: { session: Session }) {
  const m = messages().app;
  if (session.user === null) {
    return session.can_login ? (
      <a className="account" href="/auth/login">
        {m.signIn}
      </a>
    ) : null;
  }
  return (
    <div className="account">
      {session.user}
      {!session.can_edit && ` ${m.readOnly}`}{" "}
      <button
        type="button"
        onClick={() => {
          void sessionStore.getState().logout();
        }}
      >
        {m.signOut}
      </button>
    </div>
  );
}
