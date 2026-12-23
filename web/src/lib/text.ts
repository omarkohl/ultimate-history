import type { Note } from "./api";

const ENTITIES: Record<string, string> = {
  "&nbsp;": " ",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&amp;": "&",
};

export function withoutCloze(html: string): string {
  return html.replace(/\{\{c\d+::(.*?)(?:::.*?)?\}\}/g, "$1");
}

/** Field values are HTML for Anki; lists and labels show plain text. */
export function plainText(html: string): string {
  return withoutCloze(html)
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<\/?[a-z][^>]*>/gi, "")
    .replace(/&(?:nbsp|lt|gt|quot|#39|amp);/g, (e) => ENTITIES[e] ?? e)
    .trim();
}

export function titleOf(note: Note): string {
  return plainText(note.name || note.question || note.text);
}
