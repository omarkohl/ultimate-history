import type { Note } from "./api";

const ENTITIES: Record<string, string> = {
  "&nbsp;": " ",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&#39;": "'",
  "&amp;": "&",
};

/** Field values are HTML for Anki; lists and labels show plain text. */
export function plainText(html: string): string {
  return html
    .replace(/\{\{c\d+::(.*?)(?:::.*?)?\}\}/g, "$1")
    .replace(/<br\s*\/?>/gi, " ")
    .replace(/<\/?[a-z][^>]*>/gi, "")
    .replace(/&(?:nbsp|lt|gt|quot|#39|amp);/g, (e) => ENTITIES[e] ?? e)
    .trim();
}

/** Like plainText, but line breaks stay. */
export function readableText(html: string): string {
  return plainText(html.replace(/<br\s*\/?>|<\/(?:p|div|li)>/gi, "\n"));
}

export function titleOf(note: Note): string {
  return plainText(note.name || note.question || note.text);
}
