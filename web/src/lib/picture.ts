import type { Changeset, Note } from "./api";
import { messages } from "./messages";

export const ACCEPT = "image/jpeg,image/png";
export const MAX_BYTES = 10 * 1024 * 1024;

const TYPES: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
};
const EXTENSIONS = new Set([".jpg", ".jpeg", ".png"]);

const extensionOf = (name: string) =>
  name.includes(".") ? name.slice(name.lastIndexOf(".")).toLowerCase() : "";

export function imageProblem(file: File): string | null {
  const known =
    file.type === ""
      ? EXTENSIONS.has(extensionOf(file.name))
      : file.type in TYPES;
  if (!known) {
    return messages().pictures.format;
  }
  return file.size > MAX_BYTES ? messages().pictures.tooLarge : null;
}

/** The server takes the file type from the name; pasted images have none. */
export function uploadName(file: File): string {
  return EXTENSIONS.has(extensionOf(file.name))
    ? file.name
    : `pasted${TYPES[file.type] ?? ".png"}`;
}

interface ClipboardItemLike {
  kind: string;
  type: string;
  getAsFile: () => File | null;
}

export function clipboardImage(
  items: Iterable<ClipboardItemLike>,
): File | null {
  for (const item of items) {
    if (item.kind === "file" && item.type.startsWith("image/")) {
      return item.getAsFile();
    }
  }
  return null;
}

interface PasteInput {
  image: File | null;
  types: readonly string[];
  targetEditable: boolean;
  dialogOpen: boolean;
}

/** Only a pure image paste outside editable controls and dialogs counts. */
export function acceptPaste(input: PasteInput): File | null {
  const blocked =
    input.targetEditable ||
    input.dialogOpen ||
    input.types.includes("text/plain");
  return blocked ? null : input.image;
}

export function droppedImage(files: Iterable<File>): File | null {
  return [...files][0] ?? null;
}

export function needsSource(note: Note): boolean {
  return note.picture !== "" && note.source_license.trim() === "";
}

export function removePictureChangeset(note: Note): Changeset {
  return {
    actor: "local",
    dry_run: false,
    ops: [{ op: "remove_picture", note: { guid: note.guid } }],
  };
}
