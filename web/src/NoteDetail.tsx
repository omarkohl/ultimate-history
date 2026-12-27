import { useState } from "react";
import { PreviewButton } from "./PreviewButton";
import { ConfirmDelete } from "./ConfirmDelete";
import { Field } from "./Field";
import { Picture } from "./Picture";
import { Relations } from "./Relations";
import { TagEditor } from "./TagEditor";
import type { Note, NoteType, Relation, Snapshot } from "./lib/api";
import { deleteChangeset, editFields } from "./lib/editor";
import { isCard } from "./lib/filter";
import { createEditActions } from "./lib/edit-actions";
import { snapshotStore, type ApplyOutcome } from "./lib/store";
import { titleOf } from "./lib/text";
import { messages } from "./lib/messages";

const edits = createEditActions(snapshotStore);

const messagesOf = (outcome: ApplyOutcome) =>
  outcome.ok ? [] : outcome.errors.map((e) => e.message);

interface Props {
  note: Note | null;
  vocabulary: Snapshot["tags"];
  incoming: number;
  notes: Note[];
  relations: Relation[];
  byGuid: Map<string, Note>;
  onNewCard: (type: NoteType) => void;
  onDeleted: () => void;
  onLost: (message: string) => void;
  onFeedback: ((part: string | null) => void) | null;
}

export function NoteDetail({
  note,
  vocabulary,
  incoming,
  notes,
  relations,
  byGuid,
  onNewCard,
  onDeleted,
  onLost,
  onFeedback,
}: Props) {
  const [tagErrors, setTagErrors] = useState<string[]>([]);
  const [deleteErrors, setDeleteErrors] = useState<string[]>([]);
  const [confirming, setConfirming] = useState(false);

  if (note === null) {
    return <p>{messages().selectNote}</p>;
  }
  const title = titleOf(note);

  const saveField = (field: string, value: string, opened: string) =>
    edits.saveField(note.guid, field, value, opened);

  const saveTags = async (tags: string[]) => {
    const outcome = await edits.saveTags(note.guid, tags);
    if (outcome) {
      setTagErrors(messagesOf(outcome));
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
      setDeleteErrors(messagesOf(outcome));
    }
  };

  return (
    <article>
      <h2>{title}</h2>
      {!isCard(note.type) && (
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
              onComment={
                onFeedback &&
                (() => {
                  onFeedback(field);
                })
              }
            />
          </div>
        ))}
      </dl>
      <TagEditor
        tags={note.tags}
        vocabulary={vocabulary}
        errors={tagErrors}
        onChange={(tags) => void saveTags(tags)}
      />
      <Relations
        note={note}
        notes={notes}
        relations={relations}
        byGuid={byGuid}
        actions={edits}
        onNewCard={onNewCard}
      />
      <div className="note-actions">
        {onFeedback && (
          <button
            type="button"
            onClick={() => {
              onFeedback(null);
            }}
          >
            {messages().reportMistake}
          </button>
        )}
        <PreviewButton note={note} />
        <button
          type="button"
          onClick={() => {
            setDeleteErrors([]);
            setConfirming(true);
          }}
        >
          {messages().confirmDelete.deleteNote}
        </button>
      </div>
      {confirming && (
        <ConfirmDelete
          title={title}
          incoming={incoming}
          errors={deleteErrors}
          onConfirm={() => void remove()}
          onClose={() => {
            setConfirming(false);
          }}
        />
      )}
    </article>
  );
}
