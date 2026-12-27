import { useId, useRef, useState, type ReactNode } from "react";
import { PHONE, useClickOutside, useMedia } from "./hooks";
import { messages } from "./lib/messages";

interface Props {
  label: string;
  /** Number of selected values, shown on the button. */
  chosen: number;
  title: string;
  /** Shown in place of the label. */
  icon?: string;
  children: (close: () => void) => ReactNode;
}

/** A popup wider than the rest of the window; its focused input scrolls the page. */
function keepInWindow(popup: HTMLDivElement | null) {
  if (popup) {
    window.scrollTo({ left: 0 });
    const over =
      popup.getBoundingClientRect().right -
      document.documentElement.clientWidth;
    popup.style.translate = `${String(-Math.max(0, Math.ceil(over)))}px`;
  }
}

/** A button that opens the choices of one filter criterion. */
export function Menu({ label, chosen, title, icon, children }: Props) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const phone = useMedia(PHONE);
  const [open, setOpen] = useState(false);
  useClickOutside(box, open, () => {
    setOpen(false);
  });
  const close = () => {
    setOpen(false);
  };
  return (
    <div className="menu" ref={box}>
      <button
        ref={button}
        type="button"
        aria-label={icon === undefined ? undefined : label}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        className={chosen > 0 ? "is-on" : undefined}
        onClick={() => {
          setOpen(!open);
        }}
      >
        {icon === undefined ? (
          <>
            {label}
            {chosen > 0 && <span className="count">{chosen}</span>} ▾
          </>
        ) : (
          icon
        )}
      </button>
      {open && phone && <div className="sheet-backdrop" onClick={close} />}
      {open && (
        <div
          id={id}
          ref={keepInWindow}
          className="popup"
          role="dialog"
          aria-label={title}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.stopPropagation();
              close();
              button.current?.focus();
            }
          }}
        >
          {phone && (
            <div className="sheet-head">
              <strong>{title}</strong>
              <button
                type="button"
                aria-label={messages().close}
                onClick={close}
              >
                ✕
              </button>
            </div>
          )}
          {children(close)}
        </div>
      )}
    </div>
  );
}
