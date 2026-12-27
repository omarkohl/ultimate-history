import type { Note, Relation } from "./api";
import { LANGUAGE_NAMES, LANGUAGES, type Language } from "./language";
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

const TRANSLATION = new RegExp(
  `^(translations|checked)\\.(${LANGUAGES.filter((l) => l !== "en").join("|")})\\.(\\w+)$`,
);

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

export function textOf(note: Note, field: string, language: Language): string {
  if (language !== "en" && isTranslatable(field)) {
    return note.translations[language]?.texts[field] ?? "";
  }
  const value = (note as unknown as Record<string, unknown>)[field];
  return typeof value === "string" ? value : "";
}

export const descriptionOf = (relation: Relation, language: Language) =>
  language === "en"
    ? relation.description
    : (relation.translations[language] ?? "");

/** What a reader sees: their own language, else English, else any other. */
export function bestText(
  textIn: (language: Language) => string,
  language: Language,
): { text: string; language: Language } {
  const found =
    [language, ...LANGUAGES].find((l) => textIn(l) !== "") ?? language;
  return { text: textIn(found), language: found };
}

export const shownText = (note: Note, field: string, language: Language) =>
  bestText((l) => textOf(note, field, l), language).text;

export const shownDescription = (relation: Relation, language: Language) =>
  bestText((l) => descriptionOf(relation, l), language).text;

const translatedFields = (note: Note) =>
  new Set(
    Object.values(note.translations).flatMap((t) =>
      Object.keys(t.texts).filter((field) => t.texts[field] !== ""),
    ),
  );

const lacksEnglish = (note: Note) =>
  [...translatedFields(note)].some((f) => textOf(note, f, "en") === "");

/** The notes with a text, or a relation with one, that is only in another language. */
export const withoutEnglish = (notes: Note[], relations: Relation[]) =>
  new Set([
    ...notes.filter(lacksEnglish).map((n) => n.guid),
    ...relations
      .filter((r) => r.description === "" && shownDescription(r, "en") !== "")
      .map((r) => r.source_guid),
  ]);

const localized = (note: Note, language: Language): Note => ({
  ...note,
  ...Object.fromEntries(
    [...translatedFields(note)].map((f) => [f, shownText(note, f, language)]),
  ),
});

export function localizeNotes(notes: Note[], language: Language): Note[] {
  if (language === "en") {
    return notes.some(lacksEnglish)
      ? notes.map((n) => (lacksEnglish(n) ? localized(n, language) : n))
      : notes;
  }
  const { compare } = new Intl.Collator(language, { numeric: true });
  const order = [...new Set(notes.map((n) => n.type))];
  return notes
    .map((n) => {
      const note = localized(n, language);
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
  const title = (guid: string, english: string) => {
    const note = byGuid.get(guid);
    return note ? titleOf(note) : english;
  };
  return relations.map((r) => ({
    ...r,
    source_title: title(r.source_guid, r.source_title),
    target_title: title(r.target_guid, r.target_title),
    description: descriptions ? shownDescription(r, language) : r.description,
  }));
}
