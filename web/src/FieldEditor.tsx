import { useEffect, useRef } from "react";
import { fieldHint, fieldLabel, isSingleLine } from "./lib/editor";

interface Props {
  field: string;
  value: string;
  errors: string[];
  autoFocus?: boolean;
  onChange: (value: string) => void;
  onSave: () => void;
  onCancel: () => void;
}

export function FieldEditor({
  field,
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

  const id = `edit-${field}`;
  const label = fieldLabel(field);
  const single = isSingleLine(field);
  const hint = fieldHint(field);
  const described = [
    ...(hint === null ? [] : [`${id}-hint`]),
    ...(errors.length > 0 ? [`${id}-errors`] : []),
  ].join(" ");
  const common = {
    id,
    value,
    "aria-invalid": errors.length > 0,
    "aria-describedby": described || undefined,
    onChange: (
      e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>,
    ) => {
      onChange(e.target.value);
    },
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        e.stopPropagation();
        onSave();
      } else if (e.key === "Escape") {
        e.preventDefault();
        e.stopPropagation();
        onCancel();
      }
    },
  };

  return (
    <div className="field-editor">
      <label htmlFor={id}>{label}</label>
      {single ? (
        <input ref={control} {...common} />
      ) : (
        <>
          <textarea ref={control} rows={4} {...common} />
          <iframe
            className="preview"
            sandbox=""
            title={`Preview of ${label}`}
            srcDoc={value}
          />
        </>
      )}
      {hint !== null && <small id={`${id}-hint`}>{hint}</small>}
      {errors.length > 0 && (
        <div id={`${id}-errors`} role="alert" className="errors">
          {errors.map((m, i) => (
            <p key={i}>{m}</p>
          ))}
        </div>
      )}
    </div>
  );
}
