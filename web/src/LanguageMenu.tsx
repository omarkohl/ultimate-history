import { useId } from "react";
import { useStore } from "zustand";
import {
  chooseLanguage,
  LANGUAGE_NAMES,
  LANGUAGES,
  languageStore,
  type Language,
  type LanguageState,
} from "./lib/language";
import { messages } from "./lib/messages";
import { Menu } from "./Menu";

/** A link of a deck names a language, which would win at the next load. */
function choose(choice: Partial<LanguageState>) {
  const { pathname, hash } = window.location;
  window.history.replaceState(window.history.state, "", pathname + hash);
  chooseLanguage(choice, window.localStorage);
}

/** The names are in their own language, so nobody has to read the current one. */
const NAMES = LANGUAGES.map((l) => (
  <option key={l} value={l} lang={l}>
    {LANGUAGE_NAMES[l]}
  </option>
));

export function LanguageChoice() {
  const m = messages().language;
  const id = useId();
  const { ui, content } = useStore(languageStore);
  return (
    <div className="language-choice">
      <div>
        <label htmlFor={`${id}-app`}>{m.ui}</label>
        <select
          id={`${id}-app`}
          value={ui}
          onChange={(e) => {
            choose({ ui: e.target.value as Language });
          }}
        >
          {NAMES}
        </select>
      </div>
      <div>
        <label htmlFor={`${id}-notes`}>{m.content}</label>
        <select
          id={`${id}-notes`}
          value={content ?? ""}
          onChange={(e) => {
            const chosen = e.target.value;
            choose({ content: chosen === "" ? null : (chosen as Language) });
          }}
        >
          <option value="">{m.same}</option>
          {NAMES}
        </select>
      </div>
      <p className="popup-hint">{m.missingNote}</p>
    </div>
  );
}

export function LanguageMenu() {
  const m = messages().language;
  const ui = useStore(languageStore, (s) => s.ui);
  return (
    <Menu label={m.title} title={m.title} icon={ui.toUpperCase()} chosen={0}>
      {() => <LanguageChoice />}
    </Menu>
  );
}
