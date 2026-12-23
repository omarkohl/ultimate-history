import { createElement, Fragment, useMemo, type ReactNode } from "react";

const TAGS = new Set(
  "b strong i em u s sub sup br ul ol li p div span blockquote".split(" "),
);

function children(node: Node): ReactNode[] {
  return [...node.childNodes].map(toReact);
}

function toReact(node: Node, key: number): ReactNode {
  if (!(node instanceof Element)) {
    return node.nodeType === Node.TEXT_NODE ? node.textContent : null;
  }
  const tag = node.localName;
  const href = node.getAttribute("href") ?? "";
  if (tag === "script" || tag === "style") {
    return null;
  }
  if (tag === "a" && /^https?:\/\//i.test(href)) {
    return (
      <a key={key} href={href} target="_blank" rel="noopener noreferrer">
        {children(node)}
      </a>
    );
  }
  if (tag === "br") {
    return <br key={key} />;
  }
  return createElement(TAGS.has(tag) ? tag : Fragment, { key }, children(node));
}

/** Shows a field as Anki does. Only known tags, no attributes, web links only. */
export function Html({ html }: { html: string }) {
  const content = useMemo(
    () => children(new DOMParser().parseFromString(html, "text/html").body),
    [html],
  );
  return <div className="html">{content}</div>;
}
