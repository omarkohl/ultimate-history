import { useState } from "react";
import { PreviewButton } from "./PreviewButton";
import { ConfirmDelete } from "./ConfirmDelete";
import { OwnField } from "./OwnField";
import { Picture } from "./Picture";
import { Relations } from "./Relations";
import { TagEditor } from "./TagEditor";
import { Translations, type Translating } from "./Translations";
import type { Note, NoteType, Relation, Snapshot } from "./lib/api";
import { deleteChangeset, editFields } from "./lib/editor";
import { isCard } from "./lib/filter";
import { createEditActions } from "./lib/edit-actions";
import { snapshotStore, type ApplyOutcome } from "./lib/store";
import type { TagNames } from "./lib/tags";
import { messages } from "./lib/messages";

const edits = createEditActions(snapshotStore);

const messagesOf = (outcome: ApplyOutcome) =>
  outcome.ok ? [] : outcome.errors.map((e) => e.message);

interface Props {
  /** The English texts; `title` and all other notes are in the language of the notes. */
  note: Note | null;
  title: string;
  tagNames: TagNames;
  translating: Translating;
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
  title,
  tagNames,
  translating,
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
          <OwnField
            key={field}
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
        ))}
      </dl>
      <TagEditor
        tags={note.tags}
        vocabulary={vocabulary}
        names={tagNames}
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
      <Translations
        note={note}
        relations={relations}
        actions={edits}
        translating={translating}
        onLost={onLost}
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
        <PreviewButton note={note} title={title} />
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
          text={
            messages().confirmDelete.text(title) +
            (incoming > 0 ? messages().confirmDelete.incoming(incoming) : "")
          }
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
