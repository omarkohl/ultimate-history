import { useDialogFocus } from "./hooks";
import { cycleIndex } from "./lib/focus";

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
  const dialog = useDialogFocus();
  return (
    <div className="overlay" onClick={onClose}>
      <div
        className="dialog"
        ref={dialog}
        tabIndex={-1}
        role="alertdialog"
        aria-modal="true"
        aria-label="Confirm delete"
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
          Delete &ldquo;{title}&rdquo;?
          {incoming > 0 &&
            ` ${String(incoming)} relation(s) from other notes to it are deleted too.`}
        </p>
        {errors.length > 0 && (
          <div role="alert" className="errors">
            {errors.map((m, i) => (
              <p key={i}>{m}</p>
            ))}
          </div>
        )}
        <button type="button" onClick={onConfirm}>
          Delete
        </button>{" "}
        <button type="button" onClick={onClose}>
          Cancel
        </button>
      </div>
    </div>
  );
}
