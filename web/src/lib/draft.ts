import { createStore, type StoreApi } from "zustand/vanilla";
import { getDraft, postDraft, type Draft, type DraftChange } from "./api";
import { fieldLabel } from "./editor";
import { reasonOf } from "./feedback";
import { messages } from "./messages";
import { snapshotStore } from "./store";

export interface Difference {
  start: string;
  old: string;
  new: string;
  end: string;
}

function common(a: string[], b: string[]): number {
  const n = a.findIndex((word, i) => word !== b[i]);
  return n === -1 ? a.length : n;
}

/** What two texts share at both ends, in whole words. */
export function difference(old: string, now: string): Difference {
  const a = old.match(/\s+|\S+/g) ?? [];
  const b = now.match(/\s+|\S+/g) ?? [];
  const start = common(a, b);
  const end = common(a.slice(start).reverse(), b.slice(start).reverse());
  return {
    start: a.slice(0, start).join(""),
    old: a.slice(start, a.length - end).join(""),
    new: b.slice(start, b.length - end).join(""),
    end: a.slice(a.length - end).join(""),
  };
}

export function changeLabel(change: DraftChange): string {
  switch (change.field) {
    case "relation":
      return messages().changes.relationTo(change.target_title);
    case "note":
      return change.new === ""
        ? messages().changes.deleted
        : messages().changes.created;
    case "picture":
      return messages().picture;
    default:
      if (change.field.startsWith("checked.")) {
        const label = fieldLabel(change.field, change.note_type ?? undefined);
        return `${label}: ${messages().translation.stillCorrect}`;
      }
      return fieldLabel(change.field, change.note_type ?? undefined);
  }
}

export interface NoteChanges {
  title: string;
  noteId: string | null;
  changes: DraftChange[];
}

export function byNote(changes: DraftChange[]): NoteChanges[] {
  const groups = new Map<string, NoteChanges>();
  for (const change of changes) {
    const note = change.key.split(".", 1)[0] ?? "";
    const group = groups.get(note) ?? {
      title: change.note_title,
      noteId: change.note_id,
      changes: [],
    };
    group.changes.push(change);
    groups.set(note, group);
  }
  return [...groups.values()];
}

type Post = typeof postDraft;

export interface DraftClient {
  getDraft: () => Promise<Draft>;
  postDraft: (
    action: Parameters<Post>[0],
    body: Parameters<Post>[1],
  ) => Promise<void>;
  reload: () => Promise<void>;
}

/** The own changes that are not published. */
export interface DraftState {
  draft: Draft | null;
  error: string | null;
  busy: boolean;
  load: () => Promise<void>;
  /** False when the server refused; `error` has the reason. */
  act: (...args: Parameters<DraftClient["postDraft"]>) => Promise<boolean>;
}

export function createDraftStore(
  client: DraftClient = {
    getDraft: () => getDraft(),
    postDraft: (action, body) => postDraft(action, body),
    reload: () => snapshotStore.getState().load(),
  },
): StoreApi<DraftState> {
  return createStore<DraftState>((set, get) => ({
    draft: null,
    error: null,
    busy: false,
    load: async () => {
      try {
        set({ draft: await client.getDraft(), error: null });
      } catch (e) {
        set({ error: reasonOf(e) });
      }
    },
    act: async (action, body) => {
      set({ busy: true, error: null });
      let refusal: string | null = null;
      try {
        await client.postDraft(action, body);
      } catch (e) {
        refusal = reasonOf(e);
      }
      await Promise.all([get().load(), client.reload()]);
      set((s) => ({ busy: false, error: refusal ?? s.error }));
      return refusal === null;
    },
  }));
}

export const draftStore = createDraftStore();
