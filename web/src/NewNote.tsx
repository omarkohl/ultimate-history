import { useEffect, useRef, useState } from "react";
import { Errors } from "./Errors";
import { FieldEditor } from "./FieldEditor";
import { TagEditor } from "./TagEditor";
import type { ApiErrorItem, NoteType, Snapshot } from "./lib/api";
import {
  createChangeset,
  editFields,
  emptyDraft,
  errorField,
  fieldLabel,
  splitErrors,
} from "./lib/editor";
import { NOTE_TYPES, TYPE_LABELS } from "./lib/filter";
import { snapshotStore } from "./lib/store";

interface Props {
  type: NoteType;
  onType: (type: NoteType) => void;
  vocabulary: Snapshot["tags"];
  onCreated: (guid: string) => void;
  onCancel: () => void;
}

const REF = "new1";

export function NewNote({
  type,
  onType,
  vocabulary,
  onCreated,
  onCancel,
}: Props) {
  const [draft, setDraft] = useState(() => emptyDraft(type));
  const [errors, setErrors] = useState<ApiErrorItem[]>([]);
  const form = useRef<HTMLFormElement>(null);
  const refused = useRef(false);
  useEffect(() => {
    if (refused.current) {
      refused.current = false;
      const wrong = form.current?.querySelector<HTMLElement>(
        '[aria-invalid="true"]',
      );
      wrong?.focus();
      wrong?.parentElement?.scrollIntoView({ block: "nearest" });
    }
  }, [errors]);
  const { byField, general } = splitErrors(errors, [
    ...editFields(type),
    "tags",
  ]);
  const clear = (field: string) => {
    setErrors(errors.filter((e) => errorField(e) !== field));
  };

  const create = async () => {
    const outcome = await snapshotStore
      .getState()
      .apply(createChangeset(type, draft, REF));
    if (outcome.ok) {
      const guid = outcome.result.created[REF];
      if (guid) {
        onCreated(guid);
      }
    } else {
      refused.current = true;
      setErrors(outcome.errors);
    }
  };

  return (
    <form
      ref={form}
      aria-label={`New ${type}`}
      onSubmit={(e) => {
        e.preventDefault();
        void create();
      }}
    >
      <h2>New {type}</h2>
      <div role="group" aria-label="Type of the new note" className="segmented">
        {NOTE_TYPES.map((t) => (
          <button
            key={t}
            type="button"
            aria-pressed={t === type}
            onClick={() => {
              onType(t);
            }}
          >
            {TYPE_LABELS[t]}
          </button>
        ))}
      </div>
      {editFields(type).map((field, i) => (
        <FieldEditor
          key={field}
          field={field}
          label={fieldLabel(field, type)}
          value={draft.fields[field] ?? ""}
          errors={byField[field] ?? []}
          autoFocus={i === 0}
          onChange={(value) => {
            clear(field);
            setDraft({ ...draft, fields: { ...draft.fields, [field]: value } });
          }}
          onSave={() => void create()}
          onCancel={onCancel}
        />
      ))}
      <TagEditor
        tags={draft.tags}
        vocabulary={vocabulary}
        errors={byField.tags ?? []}
        onChange={(tags) => {
          clear("tags");
          setDraft({ ...draft, tags });
        }}
      />
      <button type="submit">Create</button>{" "}
      <button type="button" onClick={onCancel}>
        Cancel
      </button>
      <Errors messages={general} />
    </form>
  );
}
