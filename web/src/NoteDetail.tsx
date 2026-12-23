import { useEffect, useRef, useState } from "react";
import { ConfirmDelete } from "./ConfirmDelete";
import { FieldEditor } from "./FieldEditor";
import { Picture } from "./Picture";
import { Relations } from "./Relations";
import { TagEditor } from "./TagEditor";
import type { ApiErrorItem, Note, Relation, Snapshot } from "./lib/api";
import {
  deleteChangeset,
  draftOf,
  editFields,
  fieldLabel,
  fieldValue,
  shorten,
  splitErrors,
  updateChangeset,
} from "./lib/editor";
import { createEditActions } from "./lib/edit-actions";
import { snapshotStore } from "./lib/store";
import { titleOf } from "./lib/text";

const edits = createEditActions(snapshotStore);

interface Props {
  note: Note | null;
  vocabulary: Snapshot["tags"];
  incoming: number;
  notes: Note[];
  relations: Relation[];
  byGuid: Map<string, Note>;
  onDeleted: () => void;
}

interface Editing {
  field: string;
  value: string;
  version: string;
}

export function NoteDetail({
  note,
  vocabulary,
  incoming,
  notes,
  relations,
  byGuid,
  onDeleted,
}: Props) {
  const [editing, setEditing] = useState<Editing | null>(null);
  const [errors, setErrors] = useState<ApiErrorItem[]>([]);
  const [fromFieldSave, setFromFieldSave] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const returnTo = useRef<string | null>(null);

  useEffect(() => {
    if (editing === null && returnTo.current !== null) {
      document
        .querySelector<HTMLElement>(`[data-field="${returnTo.current}"]`)
        ?.focus();
      returnTo.current = null;
    }
  }, [editing]);

  if (note === null) {
    return <p>Select a note.</p>;
  }
  const { byField, general } = splitErrors(
    errors,
    [...(editing ? [editing.field] : []), "tags"],
    fromFieldSave ? editing?.field : undefined,
  );
  const title = titleOf(note);

  const stopEditing = () => {
    returnTo.current = editing?.field ?? null;
    setEditing(null);
    setErrors([]);
  };

  const submit = async (changeset: ReturnType<typeof updateChangeset>) => {
    if (changeset === null) {
      return true;
    }
    const outcome = await snapshotStore
      .getState()
      .apply(changeset, { early: true });
    setFromFieldSave(true);
    setErrors(outcome.ok ? [] : outcome.errors);
    return outcome.ok;
  };

  const saveField = async () => {
    if (editing === null) {
      return;
    }
    const draft = draftOf(note);
    draft.fields[editing.field] = editing.value;
    if (await submit(updateChangeset(note, draft, editing.version))) {
      stopEditing();
    }
  };

  const saveTags = async (tags: string[]) => {
    const outcome = await edits.saveTags(note.guid, tags);
    if (outcome) {
      setFromFieldSave(false);
      setErrors(outcome.ok ? [] : outcome.errors);
    }
  };

  const remove = async () => {
    const outcome = await snapshotStore
      .getState()
      .apply(deleteChangeset(note, incoming > 0));
    setFromFieldSave(false);
    if (outcome.ok) {
      setConfirming(false);
      onDeleted();
    } else {
      setErrors(outcome.errors);
    }
  };

  return (
    <article>
      <h2>{title}</h2>
      {!confirming && general.length > 0 && (
        <div role="alert" className="errors">
          {general.map((m, i) => (
            <p key={i}>{m}</p>
          ))}
        </div>
      )}
      {note.type === "person" && <Picture note={note} />}
      <dl>
        {editFields(note.type).map((field) => (
          <div key={field}>
            {editing?.field === field ? (
              <FieldEditor
                field={field}
                value={editing.value}
                errors={byField[field] ?? []}
                autoFocus
                onChange={(value) => {
                  setEditing({ ...editing, value });
                }}
                onSave={() => void saveField()}
                onCancel={stopEditing}
              />
            ) : (
              <>
                <dt>{fieldLabel(field)}</dt>
                <dd>
                  <button
                    type="button"
                    className="field-value"
                    data-field={field}
                    aria-label={`Edit ${fieldLabel(field)}: ${shorten(fieldValue(note, field), 40)}`}
                    onClick={() => {
                      setErrors([]);
                      setEditing({
                        field,
                        value: fieldValue(note, field),
                        version: note.version,
                      });
                    }}
                  >
                    {fieldValue(note, field) || "(empty)"}
                  </button>
                </dd>
              </>
            )}
          </div>
        ))}
      </dl>
      <TagEditor
        tags={note.tags}
        vocabulary={vocabulary}
        errors={byField.tags ?? []}
        onChange={(tags) => void saveTags(tags)}
      />
      <Relations
        note={note}
        notes={notes}
        relations={relations}
        byGuid={byGuid}
        actions={edits}
      />
      <p>
        <button
          type="button"
          onClick={() => {
            setErrors([]);
            setConfirming(true);
          }}
        >
          Delete note
        </button>
      </p>
      {confirming && (
        <ConfirmDelete
          title={title}
          incoming={incoming}
          errors={errors.map((e) => e.message)}
          onConfirm={() => void remove()}
          onClose={() => {
            setConfirming(false);
            setErrors([]);
          }}
        />
      )}
    </article>
  );
}
