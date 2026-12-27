import type { StoreApi } from "zustand/vanilla";
import type { Changeset, Relation } from "./api";
import type { ApplyOutcome, SnapshotState } from "./store";
import {
  draftOf,
  fieldValue,
  translationChangeset,
  updateChangeset,
} from "./editor";
import { parseTranslationField, type Translated } from "./content";
import type { Language } from "./language";
import {
  deleteRelationChangeset,
  setRelationChangeset,
  toggleAnkiChangeset,
} from "./relations";
import { messages } from "./messages";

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

  /** Note versions that own saves replaced, with the version after them. */
  const replaced = new Map<string, string>();

  async function send(
    changeset: Changeset,
    options?: { early: boolean },
  ): Promise<ApplyOutcome> {
    const before = store.getState().byGuid;
    const outcome = await store.getState().apply(changeset, options);
    if (outcome.ok) {
      for (const [guid, after] of Object.entries(outcome.result.versions)) {
        const old = before.get(guid)?.version;
        if (old !== undefined && old !== after) {
          replaced.set(old, after);
        }
      }
    }
    return outcome;
  }

  /** An editor that was open during an own save is not in conflict with it. */
  function currentVersion(opened: string, now: string): string {
    const seen = new Set<string>();
    let version = opened;
    while (version !== now && !seen.has(version)) {
      seen.add(version);
      version = replaced.get(version) ?? version;
    }
    return version === now ? now : opened;
  }

  /** `opened` is the version of the note when its editor opened. */
  function saveField(
    guid: string,
    field: string,
    value: string,
    opened: string,
  ): Promise<ApplyOutcome | null> {
    return enqueue(async () => {
      const note = store.getState().byGuid.get(guid);
      if (!note) {
        return failure("unknown_note", messages().relation.noteGone);
      }
      const base = currentVersion(opened, note.version);
      const translated = parseTranslationField(field);
      if (translated) {
        return value.trim() === fieldValue(note, field)
          ? null
          : send(translationChangeset(note, translated, value, base), {
              early: true,
            });
      }
      const draft = draftOf(note);
      draft.fields[field] = value;
      const changeset = updateChangeset(note, draft, base);
      return changeset ? send(changeset, { early: true }) : null;
    });
  }

  function saveTags(
    guid: string,
    tags: string[],
  ): Promise<ApplyOutcome | null> {
    return enqueue(async () => {
      const note = store.getState().byGuid.get(guid);
      if (!note) {
        return failure("unknown_note", messages().relation.noteGone);
      }
      const changeset = updateChangeset(note, { ...draftOf(note), tags });
      return changeset ? send(changeset) : null;
    });
  }

  /** Makes the relation if there is none; changes only the text in `language`. */
  function describeRelation(
    source: string,
    target: string,
    language: Language,
    text: string,
    reverse?: string,
  ): Promise<ApplyOutcome> {
    const describe = (from: string, to: string, own: string) => {
      const old = store
        .getState()
        .snapshot?.relations.find(
          (r) => r.source_guid === from && r.target_guid === to,
        );
      return language === "en"
        ? setRelationChangeset(from, to, own, {})
        : setRelationChangeset(from, to, old?.description ?? "", {
            translations: { [language]: own },
          });
    };
    return enqueue(() => {
      const there = describe(source, target, text.trim());
      const back =
        reverse === undefined
          ? []
          : describe(target, source, reverse.trim()).ops;
      return send({ ...there, ops: [...there.ops, ...back] });
    });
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
        : failure("unknown_relation", messages().relation.relationGone);
    });
  }

  const toggleAnki = (source: string, target: string) =>
    change(source, target, toggleAnkiChangeset);

  const markOneWay = (source: string, target: string, oneWay: boolean) =>
    change(source, target, (r) =>
      setRelationChangeset(source, target, r.description, { oneWay }),
    );

  /** The English text changed, but the translation is still correct. */
  const keepTranslation = (
    guid: string,
    language: Translated,
    field: string,
  ): Promise<ApplyOutcome> =>
    enqueue(async () => {
      const note = store.getState().byGuid.get(guid);
      return note
        ? send(
            translationChangeset(
              note,
              { part: "checked", language, field },
              "",
            ),
          )
        : failure("unknown_note", messages().relation.noteGone);
    });

  const keepRelationTranslation = (
    source: string,
    target: string,
    language: Translated,
  ) =>
    change(source, target, (r) =>
      setRelationChangeset(source, target, r.description, {
        checked: { [language]: true },
      }),
    );

  function removeRelation(
    source: string,
    target: string,
  ): Promise<ApplyOutcome> {
    return enqueue(() => send(deleteRelationChangeset(source, target)));
  }

  return {
    saveField,
    saveTags,
    describeRelation,
    toggleAnki,
    markOneWay,
    keepTranslation,
    keepRelationTranslation,
    removeRelation,
  };
}
