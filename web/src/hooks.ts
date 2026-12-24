import {
  useEffect,
  useEffectEvent,
  useRef,
  useSyncExternalStore,
  type RefObject,
} from "react";
import { resolveKey, type Action } from "./lib/keymap";
import { isTimelineHash, parseHash } from "./lib/route";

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

export function useOnTimeline(): boolean {
  const hash = useSyncExternalStore(subscribeHash, () => window.location.hash);
  return isTimelineHash(hash);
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
