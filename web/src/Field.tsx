import { useEffect, useRef, useState, type ReactNode } from "react";
import { CommentButton } from "./CommentButton";
import { FieldEditor } from "./FieldEditor";
import { Html } from "./Html";
import { useClickOutside } from "./hooks";
import type { Note } from "./lib/api";
import {
  fieldLabel,
  fieldProblem,
  fieldValue,
  shorten,
  shownValue,
  typedValue,
} from "./lib/editor";
import type { ApplyOutcome } from "./lib/store";
import { plainText } from "./lib/text";
import { messages } from "./lib/messages";

interface Props {
  note: Note;
  field: string;
  onSave: (
    field: string,
    value: string,
    opened: string,
  ) => Promise<ApplyOutcome | null>;
  /** The save was refused after the user left the note. */
  onLost: (message: string) => void;
  /** Null where the site has no feedback. */
  onComment: (() => void) | null;
  /** Stands next to the label. */
  mark?: ReactNode;
  label?: string;
  /** Shown while the field has no text of its own. */
  fallback?: string;
}

export function Field({
  note,
  field,
  onSave,
  onLost,
  onComment,
  mark,
  label = fieldLabel(field, note.type),
  fallback = "",
}: Props) {
  const m = messages();
  const [draft, setDraft] = useState<{ value: string; opened: string } | null>(
    null,
  );
  const [errors, setErrors] = useState<string[]>([]);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const refocus = useRef(false);
  const value = shownValue(field, fieldValue(note, field) || fallback);

  useEffect(() => {
    if (draft === null && refocus.current) {
      refocus.current = false;
      button.current?.focus();
    }
  }, [draft]);

  const open = () => {
    setErrors([]);
    setDraft({ value, opened: note.version });
  };
  const close = () => {
    refocus.current = box.current?.contains(document.activeElement) === true;
    setDraft(null);
    setErrors([]);
  };
  const save = async () => {
    if (draft === null) {
      return;
    }
    if (draft.value === value) {
      close();
      return;
    }
    const problem = fieldProblem(field, draft.value);
    if (problem !== null) {
      setErrors([problem]);
      return;
    }
    const outcome = await onSave(
      field,
      typedValue(field, draft.value),
      draft.opened,
    );
    if (outcome === null || outcome.ok) {
      close();
      return;
    }
    const reasons = outcome.errors.map((e) => e.message);
    if (box.current === null) {
      onLost(m.notSaved(label, reasons.join("; ")));
    } else {
      setErrors(reasons);
    }
  };
  useClickOutside(box, draft !== null, () => void save());

  if (draft !== null) {
    return (
      <div ref={box}>
        <FieldEditor
          field={field}
          label={label}
          value={draft.value}
          errors={errors}
          autoFocus
          onChange={(next) => {
            setDraft({ ...draft, value: next });
          }}
          onSave={() => void save()}
          onCancel={close}
        />
        <p className="field-actions touch-only">
          <button type="button" className="primary" onClick={() => void save()}>
            {m.save}
          </button>
          <button type="button" onClick={close}>
            {m.cancel}
          </button>
        </p>
      </div>
    );
  }
  return (
    <>
      <dt>
        {label}
        {onComment && <CommentButton label={label} onClick={onComment} />}
        {mark}
      </dt>
      <dd
        className="field-value"
        onClick={(e) => {
          const selecting = window.getSelection()?.isCollapsed === false;
          const onLink = (e.target as Element).closest("a, button") !== null;
          if (!selecting && !onLink) {
            open();
          }
        }}
      >
        {value === "" ? (
          <span className="hint">{m.empty}</span>
        ) : field.endsWith("picture_alt") ? (
          value
        ) : (
          <Html html={value} />
        )}
        <button
          ref={button}
          type="button"
          className="edit-button"
          data-field={field}
          aria-label={`${m.editField(label)}: ${shorten(plainText(value), 40)}`}
          title={m.editField(label)}
          onClick={open}
        >
          ✎
        </button>
      </dd>
    </>
  );
}
