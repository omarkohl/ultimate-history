import { useStore } from "zustand";
import {
  chooseLanguage,
  LANGUAGE_NAMES,
  LANGUAGES,
  languageStore,
  type Language,
} from "./lib/language";
import { messages } from "./lib/messages";

/** The names are in their own language, so nobody has to read the current one. */
export function LanguageMenu() {
  const ui = useStore(languageStore, (s) => s.ui);
  return (
    <select
      className="language"
      aria-label={messages().language.title}
      value={ui}
      onChange={(e) => {
        // A link of a deck names a language, which would win at the next load.
        window.history.replaceState(
          window.history.state,
          "",
          window.location.pathname + window.location.hash,
        );
        chooseLanguage(e.target.value as Language, window.localStorage);
      }}
    >
      {LANGUAGES.map((l) => (
        <option key={l} value={l} lang={l}>
          {LANGUAGE_NAMES[l]}
        </option>
      ))}
    </select>
  );
}
