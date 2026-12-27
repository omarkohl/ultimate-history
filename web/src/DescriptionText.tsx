import { useRef, useState } from "react";
import { useClickOutside } from "./hooks";

interface DescriptionInputProps {
  label: string;
  placeholder?: string;
  initial: string;
  onSave: (description: string) => Promise<boolean>;
  onClose: () => void;
}

/** `Enter` always saves; a click outside saves only a changed text. */
export function DescriptionInput({
  label,
  placeholder,
  initial,
  onSave,
  onClose,
}: DescriptionInputProps) {
  const [draft, setDraft] = useState(initial);
  const input = useRef<HTMLInputElement>(null);
  const save = async () => {
    if (await onSave(draft.trim())) {
      onClose();
    }
  };
  useClickOutside(input, true, () => {
    if (draft.trim() === initial) {
      onClose();
    } else {
      void save();
    }
  });
  return (
    <input
      ref={input}
      autoFocus
      aria-label={label}
      placeholder={placeholder}
      value={draft}
      onChange={(e) => {
        setDraft(e.target.value);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          void save();
        } else if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          onClose();
        }
      }}
    />
  );
}

interface TextProps {
  label: string;
  edit: string;
  value: string;
  empty: string;
  onSave: (description: string) => Promise<boolean>;
}

/** A text that becomes an input when it is clicked. */
export function DescriptionText({
  label,
  edit,
  value,
  empty,
  onSave,
}: TextProps) {
  const [editing, setEditing] = useState(false);
  return editing ? (
    <DescriptionInput
      label={label}
      initial={value}
      onSave={async (text) => text === value || (await onSave(text))}
      onClose={() => {
        setEditing(false);
      }}
    />
  ) : (
    <button
      type="button"
      className="field-value inline"
      data-edit="description"
      aria-label={edit}
      onClick={() => {
        setEditing(true);
      }}
    >
      {value || empty}
    </button>
  );
}
