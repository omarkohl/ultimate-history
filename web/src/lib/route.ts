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

const EXPLORE = "#/explore";
const EXPLORE_VIEWS = ["timeline", "flow", "cytoscape"] as const;

export type ExploreView = (typeof EXPLORE_VIEWS)[number];

export function exploreHash(view: ExploreView): string {
  return view === "timeline" ? EXPLORE : `${EXPLORE}/${view}`;
}

export function parseExplore(hash: string): ExploreView | null {
  return EXPLORE_VIEWS.find((view) => exploreHash(view) === hash) ?? null;
}
