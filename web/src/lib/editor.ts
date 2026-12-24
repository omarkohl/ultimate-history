import { clozeProblem } from "./cloze";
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

const LABELS: Record<string, string> = {
  known_for: "Known for",
  date_start: "Start date",
  date_end: "End date",
  source_license: "Source & license",
  picture_alt: "Picture description",
};

const SINGLE_LINE = new Set(["name", "date_start", "date_end", "picture_alt"]);

export function editFields(type: NoteType): string[] {
  return [...TYPE_FIELDS[type], ...COMMON_FIELDS];
}

const PERSON_LABELS: Record<string, string> = {
  date_start: "Birth",
  date_end: "Death",
};

export function fieldLabel(field: string, type?: NoteType): string {
  const label =
    (type === "person" ? PERSON_LABELS[field] : undefined) ??
    LABELS[field] ??
    field;
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function isSingleLine(field: string): boolean {
  return SINGLE_LINE.has(field);
}

/** Only the text of a cloze note has parts to hide. */
export const isCloze = (field: string) => field === "text";

export function fieldHint(field: string): string | null {
  if (field === "picture_alt") {
    return "What the picture shows, for people who cannot see it (alt text)";
  }
  return field.startsWith("date_")
    ? "1815, June 1815, 18 June 1815 or 44 BCE; c. before an estimate: c. June 1815"
    : null;
}

/** What the server would refuse in a field, known before it is saved. */
export function fieldProblem(field: string, value: string): string | null {
  return isCloze(field) ? clozeProblem(value) : null;
}

export function fieldValue(note: Note, field: string): string {
  const value = (note as unknown as Record<string, unknown>)[field];
  return typeof value === "string" ? value : "";
}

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

export function createChangeset(
  type: NoteType,
  draft: Draft,
  ref: string,
  about?: string,
): Changeset {
  const fields = Object.fromEntries(
    Object.entries(draft.fields)
      .map(([f, v]) => [f, v.trim()] as const)
      .filter(([, v]) => v !== ""),
  );
  return changeset([
    { op: "create_note", ref, type, fields, tags: draft.tags },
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
    const key = errorField(e);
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
