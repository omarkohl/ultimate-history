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

export type ExploreLib = "flow" | "cytoscape";

export function parseExplore(hash: string): ExploreLib | null {
  if (hash === "#/explore/flow") {
    return "flow";
  }
  return hash === "#/explore/cytoscape" ? "cytoscape" : null;
}
