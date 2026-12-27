import { useId } from "react";
import { useLanguage } from "./hooks";
import {
  chooseLanguage,
  LANGUAGE_NAMES,
  LANGUAGES,
  type Language,
} from "./lib/language";
import { messages } from "./lib/messages";
import { Menu } from "./Menu";

/** A link of a deck names a language, which would win at the next load. */
function choose(language: Language) {
  const { pathname, hash } = window.location;
  window.history.replaceState(window.history.state, "", pathname + hash);
  chooseLanguage(language, window.localStorage);
}

export function LanguageChoice() {
  const m = messages().language;
  const id = useId();
  return (
    <div className="language-choice">
      <label htmlFor={id}>{m.title}</label>
      <select
        id={id}
        value={useLanguage()}
        onChange={(e) => {
          choose(e.target.value as Language);
        }}
      >
        {LANGUAGES.map((l) => (
          <option key={l} value={l} lang={l}>
            {LANGUAGE_NAMES[l]}
          </option>
        ))}
      </select>
      <p className="popup-hint">{m.missingNote}</p>
    </div>
  );
}

export function LanguageMenu() {
  const m = messages().language;
  const ui = useLanguage();
  return (
    <Menu label={m.title} title={m.title} icon={ui.toUpperCase()} chosen={0}>
      {() => <LanguageChoice />}
    </Menu>
  );
}
