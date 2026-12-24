import type { Note } from "./api";

const ENTITIES: Record<string, string> = {
  "&nbsp;": " ",
  "&lt;": "<",
  "&gt;": ">",
  "&quot;": '"',
  "&amp;": "&",
};

function decodeEntity(entity: string, hex?: string, decimal?: string): string {
  const code = hex ? parseInt(hex, 16) : Number(decimal ?? NaN);
  return code <= 0x10ffff
    ? String.fromCodePoint(code)
    : (ENTITIES[entity] ?? entity);
}

export function withoutCloze(html: string): string {
  return html.replace(/\{\{c\d+::(.*?)(?:::.*?)?\}\}/g, "$1");
}

/** Field values are HTML for Anki; lists and labels show plain text. */
export function plainText(html: string): string {
  return withoutCloze(html)
    .replace(/\s*<(?:br|\/?(?:[uo]l|li|p|div))\b[^>]*>\s*/gi, " ")
    .replace(/<\/?[a-z][^>]*>/gi, "")
    .replace(/ {2,}/g, " ")
    .replace(/&(?:nbsp|lt|gt|quot|amp|#x([\da-f]+)|#(\d+));/gi, decodeEntity)
    .trim();
}

export function titleOf(note: Note): string {
  return plainText(note.name || note.question || note.text);
}
