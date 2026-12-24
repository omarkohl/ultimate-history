const PREFIX = "#/note/";

export function parseHash(hash: string): { noteId: string | null } {
  if (!hash.startsWith(PREFIX)) {
    return { noteId: null };
  }
  try {
    const id = decodeURIComponent(hash.slice(PREFIX.length));
    return { noteId: id === "" ? null : id };
  } catch {
    return { noteId: null };
  }
}

export function noteHash(id: string): string {
  return PREFIX + encodeURIComponent(id);
}

export const TIMELINE_HASH = "#/timeline";
/** The name of the timeline before it was renamed; old links use it. */
const OLD_TIMELINE_HASH = "#/explore";

export const isTimelineHash = (hash: string) =>
  hash === TIMELINE_HASH || hash === OLD_TIMELINE_HASH;
