import { clozeProblem } from "./cloze";
import {
  inLanguage,
  isTranslatable,
  parseTranslationField,
  textOf,
  translationField,
  type TranslationField,
} from "./content";
import { readDate, showDate } from "./dates";
import { languageStore, type Language } from "./language";
import { messages } from "./messages";
import type { Messages } from "./messages/en";
import type { ApiErrorItem, Changeset, Note, NoteType, Snapshot } from "./api";

export interface Draft {
  fields: Record<string, string>;
  tags: string[];
}

const TYPE_FIELDS: Record<NoteType, string[]> = {
  person: ["name", "known_for", "date_start", "date_end"],
  event: ["name", "summary", "date_start", "date_end"],
  qa: ["question", "answer"],
  cloze: ["text"],
  period: ["name", "summary", "date_start", "date_end"],
};

const COMMON_FIELDS = ["notes", "source_license"];

const SINGLE_LINE = new Set(["name", "date_start", "date_end", "picture_alt"]);

export function editFields(type: NoteType): string[] {
  return [...TYPE_FIELDS[type], ...COMMON_FIELDS];
}

const PERSON_LABELS: Record<string, keyof Messages["fields"]> = {
  date_start: "birth",
  date_end: "death",
};

export function fieldLabel(field: string, type?: NoteType): string {
  const translated = parseTranslationField(field);
  if (translated) {
    const label = fieldLabel(translated.field, type);
    return inLanguage(label, translated.language);
  }
  const labels: Record<string, string> = messages().fields;
  const own = type === "person" ? PERSON_LABELS[field] : undefined;
  return labels[own ?? field] ?? field;
}

const baseOf = (field: string) => parseTranslationField(field)?.field ?? field;

export function isSingleLine(field: string): boolean {
  return SINGLE_LINE.has(baseOf(field));
}

/** Only the text of a cloze note has parts to hide. */
export const isCloze = (field: string) => baseOf(field) === "text";

export function fieldHint(field: string): string | null {
  if (baseOf(field) === "picture_alt") {
    return messages().altHint;
  }
  return isDate(field) ? messages().dateHint : null;
}

/** What the server would refuse in a field, known before it is saved. */
export function fieldProblem(field: string, value: string): string | null {
  return isCloze(field) ? clozeProblem(value) : null;
}

export function fieldValue(note: Note, field: string): string {
  const translated = parseTranslationField(field);
  if (translated) {
    return (
      note.translations[translated.language]?.texts[translated.field] ?? ""
    );
  }
  return textOf(note, field, "en");
}

/** The text that an editor with this language changes. */
export const editedField = (field: string, language: Language) =>
  language !== "en" && isTranslatable(field)
    ? translationField(language, field)
    : field;

const isDate = (field: string) => field.startsWith("date_");

/** What a person sees and types; the data has English dates. */
export const shownValue = (field: string, value: string) =>
  isDate(field) ? showDate(value) : value;

export const typedValue = (field: string, value: string) =>
  isDate(field) ? readDate(value, languageStore.getState().ui) : value;

export function draftOf(note: Note): Draft {
  return {
    fields: Object.fromEntries(
      editFields(note.type).map((f) => [f, fieldValue(note, f)]),
    ),
    tags: [...note.tags],
  };
}

export function emptyDraft(type: NoteType, tags: string[] = []): Draft {
  return {
    fields: Object.fromEntries(editFields(type).map((f) => [f, ""])),
    tags,
  };
}

function changeset(ops: Changeset["ops"]): Changeset {
  return { actor: "local", dry_run: false, ops };
}

export function updateChangeset(
  note: Note,
  draft: Draft,
  baseVersion: string = note.version,
): Changeset | null {
  const fields = Object.fromEntries(
    Object.entries(draft.fields)
      .map(([f, v]) => [f, v.trim()] as const)
      .filter(([f, v]) => v !== fieldValue(note, f)),
  );
  const tagsChanged = draft.tags.join("\n") !== note.tags.join("\n");
  if (Object.keys(fields).length === 0 && !tagsChanged) {
    return null;
  }
  return changeset([
    {
      op: "update_note",
      note: { guid: note.guid },
      version: baseVersion,
      fields,
      ...(tagsChanged ? { tags: draft.tags } : {}),
    },
  ]);
}

/** One text in another language; `checked` says that it is still correct. */
export function translationChangeset(
  note: Note,
  { part, language, field }: TranslationField,
  value: string,
  baseVersion: string = note.version,
): Changeset {
  const change =
    part === "checked"
      ? { checked: { [language]: { [field]: true } } }
      : { translations: { [language]: { [field]: value.trim() } } };
  return changeset([
    {
      op: "update_note",
      note: { guid: note.guid },
      version: baseVersion,
      fields: {},
      ...change,
    },
  ]);
}

/** The texts are in the language of the app; English can come later. */
export function createChangeset(
  type: NoteType,
  draft: Draft,
  ref: string,
  about?: string,
): Changeset {
  const { ui } = languageStore.getState();
  const filled = Object.entries(draft.fields)
    .map(([f, v]) => [f, typedValue(f, v.trim())] as const)
    .filter(([, v]) => v !== "");
  const isOwn = (field: string) => ui !== "en" && isTranslatable(field);
  const texts = Object.fromEntries(filled.filter(([f]) => isOwn(f)));
  return changeset([
    {
      op: "create_note",
      ref,
      type,
      fields: Object.fromEntries(filled.filter(([f]) => !isOwn(f))),
      tags: draft.tags,
      ...(ui === "en" ? {} : { translations: { [ui]: texts } }),
    },
    ...(about === undefined
      ? []
      : [
          {
            op: "set_relation" as const,
            source: { ref },
            target: { guid: about },
            description: "",
          },
        ]),
  ]);
}

export function deleteChangeset(note: Note, force: boolean): Changeset {
  return changeset([
    {
      op: "delete_note",
      note: { guid: note.guid },
      version: note.version,
      force,
    },
  ]);
}

export function errorField(error: ApiErrorItem): string {
  return error.field.replace(/^fields\./, "");
}

export function errorsByField(
  errors: ApiErrorItem[],
): Record<string, string[]> {
  const grouped: Record<string, string[]> = {};
  for (const e of errors) {
    const key = errorField(e);
    (grouped[key] ??= []).push(e.message);
  }
  return grouped;
}

export function availableTags(
  vocabulary: Snapshot["tags"],
  chosen: string[],
): string[] {
  const taken = new Set(chosen);
  return vocabulary.map((t) => t.name).filter((name) => !taken.has(name));
}

export function splitErrors(
  errors: ApiErrorItem[],
  shown: string[],
): { byField: Record<string, string[]>; general: string[] } {
  const byField: Record<string, string[]> = {};
  const general: string[] = [];
  for (const e of errors) {
    const name = errorField(e);
    const key = shown.includes(name) ? name : baseOf(name);
    if (shown.includes(key)) {
      (byField[key] ??= []).push(e.message);
    } else {
      general.push(e.message);
    }
  }
  return { byField, general };
}

export function shorten(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}
