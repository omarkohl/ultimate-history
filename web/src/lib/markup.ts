const URL_PART = String.raw`https?:\/\/(?:[^\s()<>"]|\([^\s()<>"]*\))+`;
const LINK = String.raw`\[([^\]\n]+)\]\((${URL_PART})\)`;
const PIECES = new RegExp(`${LINK}|<[^>]*>|(?:(?!${LINK})[^<])+|<`, "g");
const ANCHOR = new RegExp(`<a href="(${URL_PART})">([^<\\]\\n]+)</a>`, "g");

function emphasis(text: string): string {
  return text
    .replace(/\*\*(?=\S)([^*\n]+)(?<=\S)\*\*/g, "<b>$1</b>")
    .replace(/\*(?=\S)([^*\n]+)(?<=\S)\*/g, "<i>$1</i>")
    .replace(/\n/g, "<br>");
}

/** Line breaks, *italic*, **bold** and [text](url) become HTML; HTML stays. */
export function toHtml(simple: string): string {
  return simple.replace(
    PIECES,
    (piece: string, text?: string, url?: string) => {
      if (text !== undefined && url !== undefined) {
        return `<a href="${url}">${text}</a>`;
      }
      return piece.startsWith("<") ? piece : emphasis(piece);
    },
  );
}

/** The simple form, or null when it would not give exactly the same HTML back. */
export function toSimple(html: string): string | null {
  const simple = html
    .replace(ANCHOR, "[$2]($1)")
    .replace(/<b>([^<*\n]+)<\/b>/g, "**$1**")
    .replace(/<i>([^<*\n]+)<\/i>/g, "*$1*")
    .replace(/<br>/g, "\n");
  return toHtml(simple) === html ? simple : null;
}
