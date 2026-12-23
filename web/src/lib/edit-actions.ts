import type { StoreApi } from "zustand/vanilla";
import type { ApplyOutcome, SnapshotState } from "./store";
import { draftOf, updateChangeset } from "./editor";

const NOT_FOUND: ApplyOutcome = {
  ok: false,
  errors: [
    { op: null, field: "", code: "unknown_note", message: "Note not found" },
  ],
};

export function createEditActions(store: StoreApi<SnapshotState>) {
  let chain: Promise<unknown> = Promise.resolve();

  /** Tag saves run one after another, each on the version the last one produced. */
  function saveTags(
    guid: string,
    tags: string[],
  ): Promise<ApplyOutcome | null> {
    const run = async (): Promise<ApplyOutcome | null> => {
      const note = store.getState().byGuid.get(guid);
      if (!note) {
        return NOT_FOUND;
      }
      const changeset = updateChangeset(note, { ...draftOf(note), tags });
      return changeset ? store.getState().apply(changeset) : null;
    };
    const next = chain.then(run, run);
    chain = next;
    return next;
  }

  return { saveTags };
}
