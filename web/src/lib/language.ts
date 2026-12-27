import { createStore, type StoreApi } from "zustand/vanilla";

export const LANGUAGES = ["en", "de", "es"] as const;
export type Language = (typeof LANGUAGES)[number];

/** Each one in its own language, so that everybody finds theirs. */
export const LANGUAGE_NAMES: Record<Language, string> = {
  en: "English",
  de: "Deutsch",
  es: "Español",
};

const KEY = "uh-language";

const CONTENT_KEY = "uh-content-language";

export interface LanguageState {
  /** The texts of the app. */
  ui: Language;
  /** The texts of the notes; null is the language of the app. */
  content: Language | null;
}

export const contentOf = ({ ui, content }: LanguageState): Language =>
  content ?? ui;

export const languageStore = createStore<LanguageState>(() => ({
  ui: "en",
  content: null,
}));

const known = (code: string | null | undefined): Language | null =>
  LANGUAGES.find((l) => l === code?.toLowerCase().split("-")[0]) ?? null;

/** A link names the language of its deck; else the last choice, then the browser. */
export function firstLanguage(
  search: string,
  storage: Pick<Storage, "getItem">,
  browser: readonly string[],
): LanguageState {
  const saved = (key: string) => {
    try {
      return known(storage.getItem(key));
    } catch {
      return null;
    }
  };
  const wanted = browser.map(known).find((l) => l !== null);
  const linked = known(new URLSearchParams(search).get("lang"));
  return {
    ui: linked ?? saved(KEY) ?? wanted ?? "en",
    content: linked === null ? saved(CONTENT_KEY) : null,
  };
}

/** Only a choice is saved, so that others follow a change of their browser. */
export function chooseLanguage(
  choice: Partial<LanguageState>,
  storage: Pick<Storage, "setItem">,
  store: StoreApi<LanguageState> = languageStore,
): void {
  store.setState(choice);
  const { ui, content } = store.getState();
  try {
    if (choice.ui !== undefined) {
      storage.setItem(KEY, ui);
    }
    if (choice.content !== undefined) {
      storage.setItem(CONTENT_KEY, content ?? "");
    }
  } catch {
    // A blocked storage only means to choose it again.
  }
}
