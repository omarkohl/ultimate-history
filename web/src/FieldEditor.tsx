import { useEffect, useRef, useState } from "react";
import { Errors } from "./Errors";
import { Html } from "./Html";
import { hide } from "./lib/cloze";
import { fieldHint, isCloze, isSingleLine } from "./lib/editor";
import { toHtml, toSimple } from "./lib/markup";
import { messages } from "./lib/messages";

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
  const m = messages().editor;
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
  const hint = fieldHint(field) ?? (raw ? null : m.simpleHint);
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
          <span role="group" aria-label={m.editAs} className="segmented">
            <button
              type="button"
              aria-pressed={!raw}
              disabled={!canSimplify}
              title={canSimplify ? m.asText : m.onlyHtml}
              onClick={() => {
                setSimple(toSimple(value));
                control.current?.focus();
              }}
            >
              {m.text}
            </button>
            <button
              type="button"
              aria-pressed={raw}
              title={m.asHtml}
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
            title={m.newClozeTitle}
            onClick={() => {
              hidePart(true);
            }}
          >
            {m.newCloze}
          </button>
          <button
            type="button"
            title={m.sameClozeTitle}
            onClick={() => {
              hidePart(false);
            }}
          >
            {m.sameCloze}
          </button>
          <small>{m.clozeHint}</small>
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
        <div className="preview" role="group" aria-label={m.preview}>
          <Html html={value} />
        </div>
      )}
      {hint !== null && <small id={`${id}-hint`}>{hint}</small>}
    </div>
  );
}
