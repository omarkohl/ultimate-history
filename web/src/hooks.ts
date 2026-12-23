import { useEffect, useRef, useSyncExternalStore } from "react";
import { resolveKey, type Action } from "./lib/keymap";
import { parseExplore, parseHash, type ExploreView } from "./lib/route";

function subscribeHash(cb: () => void): () => void {
  window.addEventListener("hashchange", cb);
  return () => {
    window.removeEventListener("hashchange", cb);
  };
}

export function useRouteNoteId(): string | null {
  const hash = useSyncExternalStore(subscribeHash, () => window.location.hash);
  return parseHash(hash).noteId;
}

export function useExploreView(): ExploreView | null {
  const hash = useSyncExternalStore(subscribeHash, () => window.location.hash);
  return parseExplore(hash);
}

function isInteractive(target: EventTarget | null): boolean {
  return target instanceof HTMLElement && target.closest("a, button") !== null;
}

function isTyping(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable ||
      ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))
  );
}

export function useKeymap(handle: (action: Action) => boolean): void {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const action = resolveKey({
        key: e.key,
        ctrl: e.ctrlKey || e.metaKey,
        alt: e.altKey,
        shift: e.shiftKey,
        typing: isTyping(e.target),
        interactive: isInteractive(e.target),
        composing: e.isComposing,
      });
      if (action !== null && handle(action)) {
        e.preventDefault();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [handle]);
}

export function useDialogFocus(): React.RefObject<HTMLDivElement | null> {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const before = document.activeElement;
    const input = ref.current?.querySelector("input");
    (input ?? ref.current)?.focus();
    return () => {
      if (before instanceof HTMLElement) {
        before.focus();
      }
    };
  }, []);
  return ref;
}
