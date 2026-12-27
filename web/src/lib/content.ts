import type { Note, Relation } from "./api";
import { LANGUAGE_NAMES, languageStore, type Language } from "./language";
import { messages } from "./messages";
import { plainText, titleOf } from "./text";

/** The language of the translations; English is the text of the notes itself. */
export type Translated = Exclude<Language, "en">;

const TRANSLATABLE = new Set([
  "name",
  "known_for",
  "summary",
  "question",
  "answer",
  "text",
  "notes",
  "picture_alt",
]);

export const isTranslatable = (field: string) => TRANSLATABLE.has(field);

/** Of two languages that are compared, the one that is a translation. */
export const translatedOf = (a: Language, b: Language): Translated | null =>
  a !== "en" ? a : b !== "en" ? b : null;

/** The server names the translation of a field like this too. */
export const translationField = (language: Translated, field: string) =>
  `translations.${language}.${field}`;

const TRANSLATION = /^(translations|checked)\.(de|es)\.(\w+)$/;

export interface TranslationField {
  part: "translations" | "checked";
  language: Translated;
  field: string;
}

export function parseTranslationField(name: string): TranslationField | null {
  const [, part, language, field] = TRANSLATION.exec(name) ?? [];
  return field === undefined
    ? null
    : ({ part, language, field } as TranslationField);
}

/** "Name (Deutsch)" */
export const inLanguage = (label: string, language: Language) =>
  messages().translation.label(label, LANGUAGE_NAMES[language]);

/** Tells people who use another language that this text is the English one. */
export const englishLabel = (label: string, field = "text") =>
  languageStore.getState().ui !== "en" && isTranslatable(field)
    ? inLanguage(label, "en")
    : label;

/** What a reader of this language sees; a text without a translation stays English. */
export function localizeNotes(notes: Note[], language: Language): Note[] {
  if (language === "en") {
    return notes;
  }
  const { compare } = new Intl.Collator(language, { numeric: true });
  const order = [...new Set(notes.map((n) => n.type))];
  return notes
    .map((n) => {
      const texts = Object.entries(n.translations[language]?.texts ?? {});
      const note = {
        ...n,
        ...Object.fromEntries(texts.filter(([, text]) => text !== "")),
      };
      return { note, title: plainText(titleOf(note)) };
    })
    .sort(
      (a, b) =>
        order.indexOf(a.note.type) - order.indexOf(b.note.type) ||
        compare(a.title, b.title),
    )
    .map(({ note }) => note);
}

/** Names the notes in the language; only a reader needs the descriptions in it. */
export function localizeRelations(
  relations: Relation[],
  byGuid: Map<string, Note>,
  language: Language,
  descriptions = true,
): Relation[] {
  if (language === "en") {
    return relations;
  }
  const title = (guid: string, english: string) => {
    const note = byGuid.get(guid);
    return note ? titleOf(note) : english;
  };
  return relations.map((r) => ({
    ...r,
    source_title: title(r.source_guid, r.source_title),
    target_title: title(r.target_guid, r.target_title),
    description: (descriptions && r.translations[language]) || r.description,
  }));
}
