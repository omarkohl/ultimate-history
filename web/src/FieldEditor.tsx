import { useEffect, useRef, useState } from "react";
import { Errors } from "./Errors";
import { Html } from "./Html";
import { hide } from "./lib/cloze";
import { fieldHint, isCloze, isSingleLine } from "./lib/editor";
import { toHtml, toSimple } from "./lib/markup";

interface Props {
  field: string;
  label: string;
  value: string;
  errors: string[];
  autoFocus?: boolean;
  onChange: (value: string) => void;
  onSave: () => void;
  onCancel: () => void;
}

export function FieldEditor({
  field,
  label,
  value,
  errors,
  autoFocus = false,
  onChange,
  onSave,
  onCancel,
}: Props) {
  const control = useRef<HTMLInputElement & HTMLTextAreaElement>(null);
  useEffect(() => {
    if (autoFocus) {
      control.current?.focus();
    }
  }, [autoFocus]);

  const single = isSingleLine(field);
  /** The text in the simple form; null while the raw HTML is edited. */
  const [simple, setSimple] = useState(() => (single ? null : toSimple(value)));
  const raw = simple === null;
  const canSimplify = !raw || toSimple(value) !== null;

  const cloze = isCloze(field);
  const selection = useRef<[number, number] | null>(null);
  useEffect(() => {
    if (selection.current) {
      control.current?.focus();
      control.current?.setSelectionRange(...selection.current);
      selection.current = null;
    }
  });
  const change = (text: string) => {
    if (raw) {
      onChange(text);
    } else {
      setSimple(text);
      onChange(toHtml(text.trim()));
    }
  };
  const hidePart = (next: boolean) => {
    const area = control.current;
    if (area) {
      const { text, start, end } = hide(
        area.value,
        area.selectionStart,
        area.selectionEnd,
        next,
      );
      selection.current = [start, end];
      change(text);
    }
  };

  const id = `edit-${field}`;
  const hint =
    fieldHint(field) ??
    (raw
      ? null
      : "*italic*, **bold**, [link text](https://…), lines with - or 1. for a list");
  const described = [
    ...(hint === null ? [] : [`${id}-hint`]),
    ...(errors.length > 0 ? [`${id}-errors`] : []),
  ].join(" ");
  const common = {
    id,
    value: simple ?? value,
    "aria-invalid": errors.length > 0,
    "aria-describedby": described || undefined,
    onChange: (
      e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
    ) => {
      change(e.target.value);
    },
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key === "Enter" && (single || e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        e.stopPropagation();
        onSave();
      } else if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onCancel();
      } else if (cloze && e.code === "KeyC" && e.ctrlKey && e.shiftKey) {
        e.preventDefault();
        e.stopPropagation();
        hidePart(!e.altKey);
      }
    },
  };

  return (
    <div className="field-editor">
      <div className="field-head">
        <label htmlFor={id}>{label}</label>
        {!single && (
          <span role="group" aria-label="Edit as" className="segmented">
            <button
              type="button"
              aria-pressed={!raw}
              disabled={!canSimplify}
              title={
                canSimplify
                  ? "Edit as plain text with line breaks"
                  : "This HTML has parts that only the HTML editor keeps"
              }
              onClick={() => {
                setSimple(toSimple(value));
                control.current?.focus();
              }}
            >
              Text
            </button>
            <button
              type="button"
              aria-pressed={raw}
              title="Edit the raw HTML"
              onClick={() => {
                setSimple(null);
                control.current?.focus();
              }}
            >
              HTML
            </button>
          </span>
        )}
      </div>
      {cloze && (
        <p className="cloze-tools">
          <button
            type="button"
            title="Hide the selected part on a new card (Ctrl+Shift+C)"
            onClick={() => {
              hidePart(true);
            }}
          >
            New cloze
          </button>
          <button
            type="button"
            title="Hide the selected part on the same card as the last one (Ctrl+Shift+Alt+C)"
            onClick={() => {
              hidePart(false);
            }}
          >
            Same cloze
          </button>
          <small>
            Select a part, then click. With a hint: {"{{c1::Rome::a city}}"}
          </small>
        </p>
      )}
      {single ? (
        <input ref={control} {...common} />
      ) : (
        <textarea
          ref={control}
          rows={4}
          className={raw ? "raw" : undefined}
          {...common}
        />
      )}
      <Errors id={`${id}-errors`} messages={errors} />
      {!single && /[<&]/.test(value) && (
        <div className="preview" role="group" aria-label="Preview">
          <Html html={value} />
        </div>
      )}
      {hint !== null && <small id={`${id}-hint`}>{hint}</small>}
    </div>
  );
}
