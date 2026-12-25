import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useClickOutside } from "./hooks";

const MARGIN = 8;

/** A "?" that explains what is near it: on hover, or until the next click. */
export function Hint({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  const id = useId();
  const box = useRef<HTMLSpanElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const text = useRef<HTMLDivElement>(null);
  const [shown, setShown] = useState<"hover" | "kept" | null>(null);
  const open = shown !== null;
  useClickOutside(box, open, () => {
    setShown(null);
  });

  // In the top layer, because the panels cut off what is outside them.
  useLayoutEffect(() => {
    const at = button.current?.getBoundingClientRect();
    const el = text.current;
    if (!open || !at || !el) {
      return;
    }
    el.showPopover();
    const { width, height } = el.getBoundingClientRect();
    const left = Math.min(at.left, window.innerWidth - width - MARGIN);
    const below = at.bottom + height + MARGIN <= window.innerHeight;
    el.style.left = `${String(Math.max(MARGIN, left))}px`;
    el.style.top = `${String(below ? at.bottom : at.top - height)}px`;
  }, [open]);

  useEffect(() => {
    if (!open) {
      return;
    }
    const top = button.current?.getBoundingClientRect().top;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent) {
        if (e.key !== "Escape") {
          return;
        }
        e.stopPropagation();
      } else if (button.current?.getBoundingClientRect().top === top) {
        return;
      }
      setShown(null);
    };
    document.addEventListener("keydown", close, true);
    document.addEventListener("scroll", close, true);
    return () => {
      document.removeEventListener("keydown", close, true);
      document.removeEventListener("scroll", close, true);
    };
  }, [open]);

  return (
    <span
      ref={box}
      className="hint-box"
      onPointerEnter={(e) => {
        if (e.pointerType === "mouse") {
          setShown((old) => old ?? "hover");
        }
      }}
      onPointerLeave={() => {
        setShown((old) => (old === "hover" ? null : old));
      }}
    >
      <button
        ref={button}
        type="button"
        className="hint-button"
        aria-label={label}
        aria-expanded={open}
        aria-describedby={open ? id : undefined}
        onClick={() => {
          setShown(shown === "kept" ? null : "kept");
        }}
      >
        ?
      </button>
      {open && (
        <div
          ref={text}
          id={id}
          className="hint-text"
          role="note"
          popover="manual"
        >
          {children}
        </div>
      )}
    </span>
  );
}
