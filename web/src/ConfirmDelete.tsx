import { Errors } from "./Errors";
import { useDialogFocus } from "./hooks";
import { cycleIndex } from "./lib/focus";
import { messages } from "./lib/messages";

interface Props {
  title: string;
  incoming: number;
  errors: string[];
  onConfirm: () => void;
  onClose: () => void;
}

export function ConfirmDelete({
  title,
  incoming,
  errors,
  onConfirm,
  onClose,
}: Props) {
  const m = messages();
  const dialog = useDialogFocus();
  return (
    <div className="overlay" onClick={onClose}>
      <div
        className="dialog"
        ref={dialog}
        tabIndex={-1}
        role="alertdialog"
        aria-modal="true"
        aria-label={m.confirmDelete.title}
        aria-describedby="confirm-delete-text"
        onClick={(e) => {
          e.stopPropagation();
        }}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === "Escape") {
            onClose();
          } else if (e.key === "Tab") {
            e.preventDefault();
            const buttons = [...e.currentTarget.querySelectorAll("button")];
            const at = buttons.indexOf(
              document.activeElement as HTMLButtonElement,
            );
            buttons[cycleIndex(buttons.length, at, e.shiftKey)]?.focus();
          }
        }}
      >
        <p id="confirm-delete-text">
          {m.confirmDelete.text(title)}
          {incoming > 0 && m.confirmDelete.incoming(incoming)}
        </p>
        <Errors messages={errors} />
        <button type="button" onClick={onConfirm}>
          {m.delete}
        </button>{" "}
        <button type="button" onClick={onClose}>
          {m.cancel}
        </button>
      </div>
    </div>
  );
}
