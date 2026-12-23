import type { StoreApi } from "zustand/vanilla";
import type { Changeset, Relation } from "./api";
import type { ApplyOutcome, SnapshotState } from "./store";
import { draftOf, updateChangeset } from "./editor";
import {
  deleteRelationChangeset,
  setRelationChangeset,
  toggleAnkiChangeset,
} from "./relations";

const failure = (code: string, message: string): ApplyOutcome => ({
  ok: false,
  errors: [{ op: null, field: "", code, message }],
});

export function createEditActions(store: StoreApi<SnapshotState>) {
  let chain: Promise<unknown> = Promise.resolve();

  /** Saves run one after another; each reads the state the last one produced. */
  function enqueue<T>(run: () => Promise<T>): Promise<T> {
    const next = chain.then(run, run);
    chain = next;
    return next;
  }

  const send = (changeset: Changeset) => store.getState().apply(changeset);

  function saveTags(
    guid: string,
    tags: string[],
  ): Promise<ApplyOutcome | null> {
    return enqueue(async () => {
      const note = store.getState().byGuid.get(guid);
      if (!note) {
        return failure("unknown_note", "Note not found");
      }
      const changeset = updateChangeset(note, { ...draftOf(note), tags });
      return changeset ? send(changeset) : null;
    });
  }

  function setRelation(
    source: string,
    target: string,
    description: string,
    options: { important?: boolean; reverse?: string },
  ): Promise<ApplyOutcome> {
    return enqueue(() =>
      send(setRelationChangeset(source, target, description, options)),
    );
  }

  function change(
    source: string,
    target: string,
    build: (relation: Relation) => Changeset,
  ): Promise<ApplyOutcome> {
    return enqueue(async () => {
      const relation = store
        .getState()
        .snapshot?.relations.find(
          (r) => r.source_guid === source && r.target_guid === target,
        );
      return relation
        ? send(build(relation))
        : failure("unknown_relation", "Relation not found");
    });
  }

  const toggleAnki = (source: string, target: string) =>
    change(source, target, toggleAnkiChangeset);

  const markOneWay = (source: string, target: string, oneWay: boolean) =>
    change(source, target, (r) =>
      setRelationChangeset(source, target, r.description, { oneWay }),
    );

  function removeRelation(
    source: string,
    target: string,
  ): Promise<ApplyOutcome> {
    return enqueue(() => send(deleteRelationChangeset(source, target)));
  }

  return { saveTags, setRelation, toggleAnki, markOneWay, removeRelation };
}
