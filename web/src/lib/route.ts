/** "explore" is the old name of the timeline; old links use it. */
const HASH = /^#\/(note|timeline|explore)(?:\/(.+))?$/;

export interface Route {
  onTimeline: boolean;
  /** The selected note: the same in both views. */
  noteId: string | null;
}

export function parseHash(hash: string): Route {
  const [, view, id] = HASH.exec(hash) ?? [];
  const onTimeline = view === "timeline" || view === "explore";
  try {
    return { onTimeline, noteId: id ? decodeURIComponent(id) : null };
  } catch {
    return { onTimeline, noteId: null };
  }
}

export function viewHash(onTimeline: boolean, id: string | null): string {
  const view = onTimeline ? "#/timeline" : id === null ? "#/" : "#/note";
  return id === null ? view : `${view}/${encodeURIComponent(id)}`;
}

export const noteHash = (id: string) => viewHash(false, id);
