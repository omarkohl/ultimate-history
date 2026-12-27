import { languageStore } from "./language";
import { CATALOGS } from "./messages/index";
import type { Messages } from "./messages/en";

interface ServerError {
  code: string;
  message: string;
}

/** The texts of the app. A new language renders the whole app again. */
export const messages = (): Messages => CATALOGS[languageStore.getState().ui];

/** The server answers in English and names what it refuses in quotes. */
export function errorText({ code, message }: ServerError): string {
  const known = messages().errors[code];
  if (known === undefined) {
    return message;
  }
  const named = /'([^']+)'/.exec(message)?.[1];
  return named === undefined ? known : `${known}: ${named}`;
}

export const localized = <E extends ServerError>(errors: E[]): E[] =>
  errors.map((e) => ({ ...e, message: errorText(e) }));

const time = (at: string, options: Intl.DateTimeFormatOptions) =>
  new Date(at).toLocaleString(formatLocale(), options);

/** English readers are everywhere: the browser knows if it is 1/2 or 2/1. */
const formatLocale = () => {
  const { ui } = languageStore.getState();
  return ui === "en" ? undefined : ui;
};

export const formatDay = (at: string) =>
  time(at, { year: "numeric", month: "numeric", day: "numeric" });

export const formatTime = (at: string) =>
  time(at, { hour: "2-digit", minute: "2-digit", hour12: false });
