import { useEffect, useRef, useState } from "react";
import { Errors } from "./Errors";
import { FieldEditor } from "./FieldEditor";
import { TagEditor } from "./TagEditor";
import type { ApiErrorItem, Note, NoteType, Snapshot } from "./lib/api";
import {
  createChangeset,
  editFields,
  emptyDraft,
  errorField,
  fieldLabel,
  fieldProblem,
  splitErrors,
} from "./lib/editor";
import { isCard, NOTE_TYPES } from "./lib/filter";
import { snapshotStore } from "./lib/store";
import { plainText, titleOf } from "./lib/text";
import type { TagNames } from "./lib/tags";
import { messages } from "./lib/messages";

interface Props {
  type: NoteType;
  /** The note that a new question is about. */
  about: Note | null;
  names: TagNames;
  /** The notes are shown in another language than English. */
  translated: boolean;
  onType: (type: NoteType) => void;
  vocabulary: Snapshot["tags"];
  onCreated: (guid: string) => void;
  onCancel: () => void;
}

const REF = "new1";

export function NewNote({
  type,
  about,
  names,
  translated,
  onType,
  vocabulary,
  onCreated,
  onCancel,
}: Props) {
  const m = messages();
  const [draft, setDraft] = useState(() => emptyDraft(type, about?.tags));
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
    const wrong = editFields(type).flatMap((field) => {
      const message = fieldProblem(field, draft.fields[field] ?? "");
      return message === null
        ? []
        : [{ op: 0, field, code: "bad_field", message, guid: "" }];
    });
    if (wrong.length > 0) {
      refused.current = true;
      setErrors(wrong);
      return;
    }
    const outcome = await snapshotStore
      .getState()
      .apply(createChangeset(type, draft, REF, about?.guid));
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
      aria-label={m.newNote[type]}
      onSubmit={(e) => {
        e.preventDefault();
        void create();
      }}
    >
      <h2>{m.newNote[type]}</h2>
      {about && <p>{m.aboutNote(plainText(titleOf(about)))}</p>}
      {translated && <p className="hint">{m.translation.newNote}</p>}
      <div role="group" aria-label={m.typeOfNew} className="segmented">
        {NOTE_TYPES.filter((t) => about === null || isCard(t)).map((t) => (
          <button
            key={t}
            type="button"
            aria-pressed={t === type}
            onClick={() => {
              onType(t);
            }}
          >
            {m.types[t]}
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
        names={names}
        errors={byField.tags ?? []}
        onChange={(tags) => {
          clear("tags");
          setDraft({ ...draft, tags });
        }}
      />
      <p className="form-actions">
        <button type="submit">{m.create}</button>
        <button type="button" onClick={onCancel}>
          {m.cancel}
        </button>
      </p>
      <Errors messages={general} />
    </form>
  );
}
