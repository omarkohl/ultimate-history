import { useId, useState } from "react";
import { DescriptionText } from "./DescriptionText";
import { Errors } from "./Errors";
import { Field } from "./Field";
import { useLanguage } from "./hooks";
import { Html } from "./Html";
import type { Note, Relation } from "./lib/api";
import {
  bestText,
  descriptionOf,
  inLanguage,
  isTranslatable,
  shownDescription,
  shownText,
  textOf,
  translatedOf,
} from "./lib/content";
import type { createEditActions } from "./lib/edit-actions";
import { editedField, editFields, fieldLabel } from "./lib/editor";
import { LANGUAGE_NAMES, otherLanguages, type Language } from "./lib/language";
import { messages } from "./lib/messages";
import type { ApplyOutcome } from "./lib/store";
import { plainText } from "./lib/text";
import { placeKey } from "./lib/translations";

/** The language that an editor compares with the own one; the choice stays for the next note. */
export interface Translating {
  open: boolean;
  language: Language;
  old: ReadonlySet<string>;
  onChange: (change: { open?: boolean; language?: Language }) => void;
}

interface Props {
  note: Note;
  relations: Relation[];
  actions: ReturnType<typeof createEditActions>;
  translating: Translating;
  onLost: (message: string) => void;
}

/** The texts of a note in the own language, each with the same text in another one. */
export function Translations({
  note,
  relations,
  actions,
  translating,
  onLost,
}: Props) {
  const m = messages();
  const id = useId();
  const { open, language, old, onChange } = translating;
  const own = useLanguage();
  /** A mark is about the translation, also when the English text is edited. */
  const translated = translatedOf(language, own) ?? "de";
  const [errors, setErrors] = useState<string[]>([]);
  const report = async (pending: Promise<ApplyOutcome>) => {
    const outcome = await pending;
    setErrors(outcome.ok ? [] : outcome.errors.map((e) => e.message));
    return outcome.ok;
  };
  const mark = (
    textIn: (l: Language) => string,
    place: string,
    keep: () => void,
  ) =>
    textIn(language) === "" || textIn(translated) === "" ? (
      <span className="badge">{m.translation.missing}</span>
    ) : old.has(place) ? (
      <OldMark onKeep={keep} />
    ) : null;

  const fields = [...editFields(note.type), "picture_alt"].filter(
    (f) => isTranslatable(f) && shownText(note, f, own) !== "",
  );
  const described = relations.filter(
    (r) => r.source_guid === note.guid && shownDescription(r, own) !== "",
  );
  return (
    <details
      className="translations"
      open={open}
      onToggle={(e) => {
        onChange({ open: e.currentTarget.open });
      }}
    >
      <summary>{m.translation.title}</summary>
      {open && (
        <>
          <label htmlFor={id}>{m.language.title}</label>{" "}
          <select
            id={id}
            value={language}
            onChange={(e) => {
              onChange({ language: e.target.value as Language });
            }}
          >
            {otherLanguages(own).map((l) => (
              <option key={l} value={l} lang={l}>
                {LANGUAGE_NAMES[l]}
              </option>
            ))}
          </select>
          <Errors messages={errors} />
          <dl key={language}>
            {fields.map((field) => {
              const other = editedField(field, language);
              const textIn = (l: Language) => textOf(note, field, l);
              return (
                <div key={field}>
                  <Reference {...bestText(textIn, own)} />
                  <Field
                    note={note}
                    field={other}
                    label={inLanguage(fieldLabel(field, note.type), language)}
                    onSave={(name, value, opened) =>
                      actions.saveField(note.guid, name, value, opened)
                    }
                    onLost={onLost}
                    onComment={null}
                    mark={mark(
                      textIn,
                      placeKey(note.guid, field),
                      () =>
                        void report(
                          actions.keepTranslation(note.guid, translated, field),
                        ),
                    )}
                  />
                </div>
              );
            })}
            {described.map((r) => {
              const textIn = (l: Language) => descriptionOf(r, l);
              const save = (text: string) =>
                actions.describeRelation(
                  note.guid,
                  r.target_guid,
                  language,
                  text,
                );
              const title = plainText(r.target_title);
              return (
                <div key={r.target_guid}>
                  <Reference {...bestText(textIn, own)} />
                  <dt>
                    → {title}
                    {mark(
                      textIn,
                      placeKey(note.guid, "relation", r.target_guid),
                      () =>
                        void report(
                          actions.keepRelationTranslation(
                            note.guid,
                            r.target_guid,
                            translated,
                          ),
                        ),
                    )}
                  </dt>
                  <dd lang={language}>
                    <DescriptionText
                      label={inLanguage(
                        m.relation.descriptionOf.to(title),
                        language,
                      )}
                      edit={inLanguage(
                        m.relation.editDescription.to(title),
                        language,
                      )}
                      value={textIn(language)}
                      empty={m.empty}
                      onSave={(text) => report(save(text))}
                    />
                  </dd>
                </div>
              );
            })}
          </dl>
        </>
      )}
    </details>
  );
}

interface ReferenceProps {
  language: Language;
  text: string;
}

function Reference({ language, text }: ReferenceProps) {
  return (
    <div className="reference" lang={language}>
      <Html html={text} />
    </div>
  );
}

function OldMark({ onKeep }: { onKeep: () => void }) {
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
