import { useState } from "react";
import { ConfirmDelete } from "./ConfirmDelete";
import { Field } from "./Field";
import { Picture } from "./Picture";
import { Relations } from "./Relations";
import { TagEditor } from "./TagEditor";
import type { ApiErrorItem, Note, Relation, Snapshot } from "./lib/api";
import { deleteChangeset, editFields, splitErrors } from "./lib/editor";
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
  onLost: (message: string) => void;
}

export function NoteDetail({
  note,
  vocabulary,
  incoming,
  notes,
  relations,
  byGuid,
  onDeleted,
  onLost,
}: Props) {
  const [errors, setErrors] = useState<ApiErrorItem[]>([]);
  const [confirming, setConfirming] = useState(false);

  if (note === null) {
    return <p>Select a note.</p>;
  }
  const { byField, general } = splitErrors(errors, ["tags"]);
  const title = titleOf(note);

  const saveField = (field: string, value: string, opened: string) =>
    edits.saveField(note.guid, field, value, opened);

  const saveTags = async (tags: string[]) => {
    const outcome = await edits.saveTags(note.guid, tags);
    if (outcome) {
      setErrors(outcome.ok ? [] : outcome.errors);
    }
  };

  const remove = async () => {
    const outcome = await snapshotStore
      .getState()
      .apply(deleteChangeset(note, incoming > 0));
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
      {note.type === "person" && (
        <Picture note={note} onSaveField={saveField} onLost={onLost} />
      )}
      <dl>
        {editFields(note.type).map((field) => (
          <div key={field}>
            <Field
              note={note}
              field={field}
              onSave={saveField}
              onLost={onLost}
            />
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
