import { useEffect, useRef, useState } from "react";
import { CommentButton } from "./CommentButton";
import { FieldEditor } from "./FieldEditor";
import { Html } from "./Html";
import { useClickOutside } from "./hooks";
import type { Note } from "./lib/api";
import { fieldLabel, fieldProblem, fieldValue, shorten } from "./lib/editor";
import type { ApplyOutcome } from "./lib/store";
import { plainText } from "./lib/text";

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
}

export function Field({ note, field, onSave, onLost, onComment }: Props) {
  const [draft, setDraft] = useState<{ value: string; opened: string } | null>(
    null,
  );
  const [errors, setErrors] = useState<string[]>([]);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const refocus = useRef(false);
  const label = fieldLabel(field, note.type);
  const value = fieldValue(note, field);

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
    const problem = fieldProblem(field, draft.value);
    if (problem !== null) {
      setErrors([problem]);
      return;
    }
    const outcome = await onSave(field, draft.value, draft.opened);
    if (outcome === null || outcome.ok) {
      close();
      return;
    }
    const messages = outcome.errors.map((e) => e.message);
    if (box.current === null) {
      onLost(`${label} was not saved: ${messages.join("; ")}`);
    } else {
      setErrors(messages);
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
            Save
          </button>
          <button type="button" onClick={close}>
            Cancel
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
          <span className="hint">(empty)</span>
        ) : field === "picture_alt" ? (
          value
        ) : (
          <Html html={value} />
        )}
        <button
          ref={button}
          type="button"
          className="edit-button"
          data-field={field}
          aria-label={`Edit ${label}: ${shorten(plainText(value), 40)}`}
          title={`Edit ${label}`}
          onClick={open}
        >
          ✎
        </button>
      </dd>
    </>
  );
}
