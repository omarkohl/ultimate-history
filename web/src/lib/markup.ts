const URL_PART = String.raw`https?:\/\/(?:[^\s()<>"]|\([^\s()<>"]*\))+`;
const LINK = String.raw`\[([^\]\n]+)\]\((${URL_PART})\)`;
const PIECES = new RegExp(`${LINK}|<[^>]*>|(?:(?!${LINK})[^<])+|<`, "g");
const ANCHOR = new RegExp(`<a href="(${URL_PART})">([^<\\]\\n]+)</a>`, "g");
const LIST =
  /<(ul|ol)>((?:<li>(?:(?!<(?:br|li|\/li|[uo]l)\b)[^\n])+<\/li>)+)<\/\1>/g;

function emphasis(text: string): string {
  return text
    .replace(/\*\*(?=\S)([^*\n]+)(?<=\S)\*\*/g, "<b>$1</b>")
    .replace(/\*(?=\S)([^*\n]+)(?<=\S)\*/g, "<i>$1</i>")
    .replace(/\n/g, "<br>");
}

/** Lines with "- " or "1. " become a list, which needs no line breaks around it. */
function lists(simple: string): string {
  let html = "";
  let list = "";
  simple.split("\n").forEach((line, i) => {
    const [, dash, item] = /^(?:(-)|\d{1,2}\.) (.+)$/.exec(line) ?? [];
    const tag = item === undefined ? "" : dash ? "ul" : "ol";
    if (tag !== list) {
      html += (list && `</${list}>`) + (tag && `<${tag}>`);
    } else if (tag === "" && i > 0) {
      html += "\n";
    }
    html += item === undefined ? line : `<li>${item}</li>`;
    list = tag;
  });
  return html + (list && `</${list}>`);
}

function simpleList(
  whole: string,
  tag: string,
  items: string,
  at: number,
  html: string,
): string {
  const lines = [...items.matchAll(/<li>(.*?)<\/li>/g)].map(
    (m, i) => `${tag === "ul" ? "-" : `${String(i + 1)}.`} ${m[1] ?? ""}`,
  );
  const before = at > 0 ? "\n" : "";
  const after = at + whole.length < html.length ? "\n" : "";
  return before + lines.join("\n") + after;
}

/** Line breaks, lists, *italic*, **bold** and [text](url) become HTML; HTML stays. */
export function toHtml(simple: string): string {
  return lists(simple).replace(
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
    .replace(LIST, simpleList)
    .replace(ANCHOR, "[$2]($1)")
    .replace(/<b>([^<*\n]+)<\/b>/g, "**$1**")
    .replace(/<i>([^<*\n]+)<\/i>/g, "*$1*")
    .replace(/<br>/g, "\n");
  return toHtml(simple) === html ? simple : null;
}
