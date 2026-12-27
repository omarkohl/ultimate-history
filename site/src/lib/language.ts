import { APP } from "../links";

/** Each one in its own language, so that everybody finds theirs. */
export const LANGUAGES = { en: "English", de: "Deutsch", es: "Español" };
export type Language = keyof typeof LANGUAGES;

export const languageOf = (locale: string | undefined): Language =>
  locale === "de" || locale === "es" ? locale : "en";

export const pathIn = (language: Language, path: string) =>
  language === "en" ? path : `/${language}${path}`;

/** The app in this language; `hash` is a place in it. */
export function appIn(language: Language, hash = ""): string {
  if (language === "en") {
    return hash ? `${APP}/${hash}` : APP;
  }
  return `${APP}/?lang=${language}${hash}`;
}
