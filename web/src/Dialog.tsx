import type { ReactNode } from "react";
import { useDialogFocus } from "./hooks";

interface Props {
  title: string;
  onClose: () => void;
  children: ReactNode;
}

/** A page of text or a form above the app. */
export function Dialog({ title, onClose, children }: Props) {
  const dialog = useDialogFocus();
  return (
    <div
      className="overlay"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Escape") {
          onClose();
        }
      }}
    >
      <div
        className="dialog about"
        ref={dialog}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <h2>{title}</h2>
        {children}
      </div>
    </div>
  );
}
