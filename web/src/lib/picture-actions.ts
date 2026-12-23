import type { StoreApi } from "zustand/vanilla";
import { postPicture, type ChangesetResult, type Note } from "./api";
import { imageProblem, removePictureChangeset, uploadName } from "./picture";
import type { ApplyOutcome, SnapshotState } from "./store";

export function createPictureActions(
  store: StoreApi<SnapshotState>,
  upload: (
    id: string,
    file: File,
    alt: string,
  ) => Promise<ChangesetResult> = postPicture,
) {
  function setPicture(
    note: Note,
    file: File,
    alt: string,
  ): Promise<ApplyOutcome> {
    const problem = imageProblem(file);
    if (problem !== null) {
      return Promise.resolve({
        ok: false,
        errors: [
          { op: null, field: "file", code: "bad_upload", message: problem },
        ],
      });
    }
    const named = new File([file], uploadName(file), { type: file.type });
    return store.getState().submit(() => upload(note.id, named, alt));
  }

  function removePicture(note: Note): Promise<ApplyOutcome> {
    return store.getState().apply(removePictureChangeset(note));
  }

  return { setPicture, removePicture };
}
