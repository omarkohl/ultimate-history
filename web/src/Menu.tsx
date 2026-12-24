import { useId, useRef, useState, type ReactNode } from "react";
import { useClickOutside } from "./hooks";

interface Props {
  label: string;
  /** Number of selected values, shown on the button. */
  chosen: number;
  title: string;
  children: (close: () => void) => ReactNode;
}

/** A button that opens the choices of one filter criterion. */
export function Menu({ label, chosen, title, children }: Props) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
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
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        className={chosen > 0 ? "is-on" : undefined}
        onClick={() => {
          setOpen(!open);
        }}
      >
        {label}
        {chosen > 0 && <span className="count">{chosen}</span>} ▾
      </button>
      {open && (
        <div
          id={id}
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
          {children(close)}
        </div>
      )}
    </div>
  );
}
