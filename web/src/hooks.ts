import {
  useCallback,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useSyncExternalStore,
  type RefObject,
} from "react";
import { useStore } from "zustand";
import { resolveKey, type Action } from "./lib/keymap";
import { languageStore } from "./lib/language";
import { parseHash, type Route } from "./lib/route";

function subscribeHash(cb: () => void): () => void {
  window.addEventListener("hashchange", cb);
  return () => {
    window.removeEventListener("hashchange", cb);
  };
}

export function useRoute(): Route {
  return parseHash(
    useSyncExternalStore(subscribeHash, () => window.location.hash),
  );
}

/** One screen at a time; the same width as in style.css. */
export const PHONE = "(max-width: 900px)";
/** Room for the list next to the open note; the same size as in style.css. */
export const TABLET =
  "(min-width: 700px) and (max-width: 900px) and (min-height: 501px)";
/** No mouse, so also no hints about keys. */
export const TOUCH = "(hover: none)";

export const useLanguage = () => useStore(languageStore, (s) => s.ui);

export function useMedia(query: string): boolean {
  const subscribe = useCallback(
    (cb: () => void) => {
      const media = window.matchMedia(query);
      media.addEventListener("change", cb);
      return () => {
        media.removeEventListener("change", cb);
      };
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
  );
}

function savedTop(): number {
  const state: unknown = window.history.state;
  return typeof state === "object" &&
    state !== null &&
    "top" in state &&
    typeof state.top === "number"
    ? state.top
    : 0;
}

/** A new page starts at its top; the way back in the history keeps its place. */
export function useScrollPlace(
  ref: RefObject<HTMLElement | null>,
  page: string | null,
): void {
  useLayoutEffect(() => {
    ref.current?.scrollTo(0, savedTop());
    window.scrollTo(0, 0);
  }, [ref, page]);
}

export function saveScrollPlace(e: React.UIEvent): void {
  window.history.replaceState({ top: e.currentTarget.scrollTop }, "");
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

/** A click counts only when it also started outside, so text can be selected. */
export function useClickOutside(
  box: RefObject<HTMLElement | null>,
  active: boolean,
  onOutside: () => void,
): void {
  const handle = useEffectEvent(onOutside);
  useEffect(() => {
    if (!active) {
      return;
    }
    let outside = false;
    const down = (e: PointerEvent) => {
      outside =
        e.target instanceof Node && box.current?.contains(e.target) === false;
    };
    const click = () => {
      if (outside) {
        outside = false;
        handle();
      }
    };
    document.addEventListener("pointerdown", down, true);
    document.addEventListener("click", click, true);
    return () => {
      document.removeEventListener("pointerdown", down, true);
      document.removeEventListener("click", click, true);
    };
  }, [active, box]);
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
