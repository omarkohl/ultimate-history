import { createStore } from "zustand/vanilla";

export const LANGUAGES = ["en", "de", "es", "pt"] as const;
export type Language = (typeof LANGUAGES)[number];

/** Each one in its own language, so that everybody finds theirs. */
export const LANGUAGE_NAMES: Record<Language, string> = {
  en: "English",
  de: "Deutsch",
  es: "Español",
  pt: "Português",
};

/** By name, as in the list that shows them. */
export const otherLanguages = (language: Language): Language[] =>
  LANGUAGES.filter((l) => l !== language).sort((a, b) =>
    LANGUAGE_NAMES[a].localeCompare(LANGUAGE_NAMES[b]),
  );

export const firstOther = (language: Language): Language =>
  language === "en" ? (otherLanguages(language)[0] ?? "en") : "en";

const KEY = "uh-language";

export const languageStore = createStore<{ ui: Language }>(() => ({
  ui: "en",
}));

const known = (code: string | null | undefined): Language | null =>
  LANGUAGES.find((l) => l === code?.toLowerCase().split("-")[0]) ?? null;

/** A link names the language of its deck; else the last choice, then the browser. */
export function firstLanguage(
  search: string,
  storage: Pick<Storage, "getItem">,
  browser: readonly string[],
): Language {
  const saved = () => {
    try {
      return known(storage.getItem(KEY));
    } catch {
      return null;
    }
  };
  const wanted = browser.map(known).find((l) => l !== null);
  const linked = known(new URLSearchParams(search).get("lang"));
  return linked ?? saved() ?? wanted ?? "en";
}

/** Only a choice is saved, so that others follow a change of their browser. */
export function chooseLanguage(
  ui: Language,
  storage: Pick<Storage, "setItem">,
): void {
  languageStore.setState({ ui });
  try {
    storage.setItem(KEY, ui);
  } catch {
    // A blocked storage only means to choose it again.
  }
}
