import { createStore, type StoreApi } from "zustand/vanilla";
import { getTranslations, type TranslationReport } from "./api";
import type { Translated } from "./content";
import type { GapKind, Gaps } from "./gaps";

export interface TranslationState {
  language: Translated | null;
  missing: ReadonlySet<string>;
  /** Places whose English text changed after the translation. */
  old: ReadonlySet<string>;
  load: (language: Translated | null) => Promise<void>;
}

const NOTHING = {
  language: null,
  missing: new Set<string>(),
  old: new Set<string>(),
};

type Place = TranslationReport["old"][number];

const guidOf = (key: string) => key.split(" ")[0] ?? "";

/** One text: a field of a note, or the description of its relation to a target. */
export const placeKey = (guid: string, field: string, target = "") =>
  `${guid} ${field} ${target}`;

const keys = (places: Place[]) =>
  new Set(places.map((p) => placeKey(p.guid, p.field, p.target_guid ?? "")));

export function createTranslationStore(
  fetchReport: (
    language: Translated,
  ) => Promise<TranslationReport> = getTranslations,
): StoreApi<TranslationState> {
  let latest = 0;
  return createStore<TranslationState>((set, get) => ({
    ...NOTHING,
    load: async (language) => {
      const call = ++latest;
      if (language !== get().language) {
        set({ ...NOTHING, language });
      }
      if (language === null) {
        return;
      }
      try {
        const { missing, old } = await fetchReport(language);
        if (call === latest) {
          set({ missing: keys(missing), old: keys(old) });
        }
      } catch {
        // Only marks depend on it; the next change of the data asks again.
      }
    },
  }));
}

export const translationStore = createTranslationStore();

export function withTranslationGaps(
  gaps: Gaps,
  {
    missing,
    old,
    untold,
  }: Pick<TranslationState, "missing" | "old"> & {
    /** The GUIDs of notes with a text that is not in English. */
    untold: ReadonlySet<string>;
  },
): Gaps {
  const next: Gaps = new Map(gaps);
  const add = (places: ReadonlySet<string>, kind: GapKind) => {
    for (const guid of new Set([...places].map(guidOf))) {
      next.set(guid, new Set([...(next.get(guid) ?? []), kind]));
    }
  };
  add(missing, "missing-translation");
  add(old, "old-translation");
  add(untold, "missing-english");
  return next;
}
