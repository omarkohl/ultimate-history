import { createStore, type StoreApi } from "zustand/vanilla";
import { getSession, postLogout, type Session } from "./api";

export interface SessionClient {
  getSession: () => Promise<Session>;
  postLogout: () => Promise<void>;
}

export interface SessionState {
  session: Session | null;
  load: () => Promise<void>;
  logout: () => Promise<void>;
}

/** Also the fallback: the server refuses what a user may not do. */
const LOCAL: Session = {
  hosted: false,
  can_edit: true,
  can_publish: true,
  can_login: false,
  user: null,
  privacy: null,
  version: "",
};

const EDITS = new Set([
  "edit",
  "save",
  "new-note",
  "add-relation",
  "toggle-anki",
  "undo",
]);
const ANKI = new Set(["sync"]);

export function allows(session: Session, action: string): boolean {
  return (
    (session.can_edit || !EDITS.has(action)) &&
    (!session.hosted || !ANKI.has(action))
  );
}

export function createSessionStore(
  client: SessionClient = {
    getSession: () => getSession(),
    postLogout: () => postLogout(),
  },
): StoreApi<SessionState> {
  return createStore<SessionState>((set, get) => ({
    session: null,
    load: async () => {
      try {
        set({ session: await client.getSession() });
      } catch {
        set({ session: LOCAL });
      }
    },
    logout: async () => {
      await client.postLogout();
      await get().load();
    },
  }));
}

export const sessionStore = createSessionStore();
