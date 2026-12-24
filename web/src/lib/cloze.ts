const PART = /^c([1-9]\d*)(:{0,2})([\s\S]*)$/;

export interface Selected {
  text: string;
  start: number;
  end: number;
}

function lastNumber(text: string): number {
  return Math.max(
    0,
    ...[...text.matchAll(/\{\{c(\d+)::/g)].map((m) => Number(m[1])),
  );
}

/** Hides the selected part, with the next number or again with the last one. */
export function hide(
  text: string,
  start: number,
  end: number,
  next: boolean,
): Selected {
  const chosen = text.slice(start, end);
  const answer = chosen.trim();
  const from = start + chosen.length - chosen.trimStart().length;
  const last = lastNumber(text);
  const open = `{{c${String(next ? last + 1 : Math.max(1, last))}::`;
  const at = answer === "" ? start : from;
  const rest = answer === "" ? end : from + answer.length;
  return {
    text: `${text.slice(0, at)}${open}${answer}}}${text.slice(rest)}`,
    start: at + open.length,
    end: at + open.length + answer.length,
  };
}

function partProblem(part: string): string | null {
  const shown = `{{${part}}}`;
  const [, , colons, content = ""] = PART.exec(part) ?? [];
  if (colons === undefined) {
    return `${shown} needs a number: {{c1::answer}}`;
  }
  if (colons !== "::") {
    return `${shown} needs two colons after the number: {{c1::answer}}`;
  }
  return content.split("::")[0]?.trim() === ""
    ? `${shown} is empty: write the answer after the two colons`
    : null;
}

export function clozeProblem(text: string): string | null {
  let open: number | null = null;
  let parts = 0;
  for (const { 0: mark, index } of text.matchAll(/\{\{|\}\}/g)) {
    if (mark === "{{") {
      if (open !== null) {
        const closed = text.slice(open).includes("}}");
        return closed
          ? "A hidden part cannot be inside another one: close the first with }}"
          : "A hidden part is not closed with }}";
      }
      open = index;
    } else if (open === null) {
      return "There is a }} with no {{ before it";
    } else {
      const problem = partProblem(text.slice(open + 2, index));
      if (problem !== null) {
        return problem;
      }
      parts += 1;
      open = null;
    }
  }
  if (open !== null) {
    return "A hidden part is not closed with }}";
  }
  return parts === 0
    ? "Hide at least one part: select it and click “New cloze”"
    : null;
}
