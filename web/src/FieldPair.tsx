import type { ComponentProps } from "react";
import { Errors } from "./Errors";
import { Field } from "./Field";
import type { Note } from "./lib/api";
import {
  isTranslatable,
  translationField,
  type Translated,
} from "./lib/content";
import { fieldValue } from "./lib/editor";
import { messages } from "./lib/messages";
import { placeKey } from "./lib/translations";
import { useState } from "react";
import type { ApplyOutcome } from "./lib/store";

/** The language that is edited next to the English text, and what is old in it. */
export interface Translating {
  language: Translated;
  old: ReadonlySet<string>;
}

type Props = Omit<ComponentProps<typeof Field>, "mark"> & {
  translating: Translating | null;
  onKeep: (note: Note, field: string) => Promise<ApplyOutcome>;
};

/** A field, and below it the same text in the language of the notes. */
export function FieldPair({ translating, onKeep, ...field }: Props) {
  const [errors, setErrors] = useState<string[]>([]);
  const m = messages().translation;
  const { note, field: name } = field;
  const both =
    translating !== null &&
    isTranslatable(name) &&
    fieldValue(note, name) !== "";
  if (!both) {
    return (
      <div>
        <Field {...field} />
      </div>
    );
  }
  const own = translationField(translating.language, name);
  const isMissing = fieldValue(note, own) === "";
  const isOld = !isMissing && translating.old.has(placeKey(note.guid, name));
  const keep = async () => {
    const outcome = await onKeep(note, name);
    setErrors(outcome.ok ? [] : outcome.errors.map((e) => e.message));
  };
  return (
    <>
      <div>
        <Field {...field} />
      </div>
      <div className="translation" lang={translating.language}>
        <Field
          {...field}
          field={own}
          onComment={null}
          mark={
            isMissing ? (
              <span className="badge">{m.missing}</span>
            ) : isOld ? (
              <OldMark onKeep={() => void keep()} />
            ) : null
          }
        />
        <Errors messages={errors} />
      </div>
    </>
  );
}

export function OldMark({ onKeep }: { onKeep: () => void }) {
  const m = messages().translation;
  return (
    <>
      <span className="badge is-old">{m.old}</span>
      <button
        type="button"
        className="quiet"
        title={m.stillCorrectTitle}
        onClick={onKeep}
      >
        {m.stillCorrect}
      </button>
    </>
  );
}
