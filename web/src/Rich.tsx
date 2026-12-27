import { Fragment, type ReactNode } from "react";

type Parts = Record<string, (content: string) => ReactNode>;

const BOLD: Parts = { b: (content) => <strong>{content}</strong> };

/** A text of a catalog in which `<name>…</name>` stands for an element. */
export function Rich({ text, parts = {} }: { text: string; parts?: Parts }) {
  const all = { ...BOLD, ...parts };
  return text.split(/(<\w+>.*?<\/\w+>)/).map((piece, i) => {
    const [, name = "", content = ""] = /^<(\w+)>(.*)<\/\1>$/.exec(piece) ?? [];
    return <Fragment key={i}>{all[name]?.(content) ?? piece}</Fragment>;
  });
}
