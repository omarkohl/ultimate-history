import { afterEach, expect, test, vi } from "vitest";
import { formatYear } from "./axis";
import {
  chooseLanguage,
  firstLanguage,
  firstOther,
  languageStore,
  LANGUAGES,
  otherLanguages,
} from "./language";
import { errorText, messages } from "./messages";
import { CATALOGS } from "./messages/index";
import { parsePeriod, parseYear } from "./years";

const storage = (saved: string | null) => ({ getItem: () => saved });

afterEach(() => {
  languageStore.setState({ ui: "en" });
});

test("the first language is that of the link, the last choice or the browser", () => {
  const browser = ["fr-FR", "es-MX", "de"];
  expect(firstLanguage("", storage(null), browser)).toBe("es");
  expect(firstLanguage("", storage("de"), browser)).toBe("de");
  expect(firstLanguage("?lang=en", storage("de"), browser)).toBe("en");
  expect(firstLanguage("?lang=xx", storage("yy"), ["fr"])).toBe("en");
});

test("a text is compared with English, or with the first other language", () => {
  expect(otherLanguages("es")).toEqual(["de", "en", "pt"]);
  expect(firstOther("es")).toBe("en");
  expect(otherLanguages("en")).toEqual(["de", "es", "pt"]);
  expect(firstOther("en")).toBe("de");
});

test("a blocked storage does not stop the app", () => {
  const blocked = () => {
    throw new Error("blocked");
  };
  expect(firstLanguage("", { getItem: blocked }, ["de"])).toBe("de");
  chooseLanguage("es", { setItem: blocked });
  expect(messages().save).toBe("Guardar");
});

test("a choice is remembered", () => {
  const setItem = vi.fn();
  chooseLanguage("de", { setItem });
  expect(setItem).toHaveBeenCalledWith("uh-language", "de");
  expect(messages().save).toBe("Speichern");
});

const markup = (text: string) =>
  [...text.matchAll(/<(\w+)>/g)].map((m) => m[1]);

test.each(["de", "es", "pt"] as const)(
  "%s keeps the marks of rich texts",
  (lang) => {
    const texts = (value: object): Record<string, string> =>
      Object.fromEntries(
        Object.entries(value).flatMap(([key, v]): [string, string][] =>
          typeof v === "string"
            ? [[key, v]]
            : typeof v === "object" && v !== null
              ? Object.entries(texts(v as object)).map(([k, t]) => [
                  `${key}.${k}`,
                  t,
                ])
              : [],
        ),
      );
    const found = texts(CATALOGS[lang]);
    for (const [key, text] of Object.entries(texts(CATALOGS.en))) {
      expect(markup(found[key] ?? "").sort(), key).toEqual(markup(text).sort());
      expect(found[key], key).not.toBe("");
    }
  },
);

type Text = (...values: unknown[]) => string;

const functions = (value: object, path = ""): [string, Text][] =>
  Object.entries(value).flatMap(([key, v]): [string, Text][] =>
    typeof v === "function"
      ? [[`${path}${key}`, v as Text]]
      : typeof v === "object" && v !== null
        ? functions(v as object, `${path}${key}.`)
        : [],
  );

test.each(LANGUAGES)("%s uses every value that a text gets", (lang) => {
  const own = new Map(functions(CATALOGS[lang]));
  for (const [key, english] of functions(CATALOGS.en)) {
    for (const values of [
      [1, 7],
      [3, 9],
    ]) {
      const text = own.get(key)?.(...values) ?? "";
      expect(text, key).not.toMatch(/undefined|NaN/);
      for (const value of values.map(String)) {
        const used = english(...values).includes(value);
        expect(text.includes(value), `${key} ${value}`).toBe(used);
      }
    }
  }
});

test("an error of the server gets the language and keeps what it names", () => {
  const error = (code: string, message: string) => ({
    op: 0,
    field: "",
    code,
    message,
  });
  const tag = error("unknown_tag", "unknown tag 'UH::X'");
  expect(errorText(tag)).toBe("unknown tag 'UH::X'");
  languageStore.setState({ ui: "de" });
  expect(errorText(tag)).toBe(
    "Dieses Schlagwort ist nicht in der Liste: UH::X",
  );
  expect(errorText(error("odd", "an odd error"))).toBe("an odd error");
});

test.each([
  ["de", -500, "500 v. Chr."],
  ["de", -12_000, "12.000 v. Chr."],
  ["de", -4_500_000_000, "4,5 Mrd. v. Chr."],
  ["de", -1_700_000, "1,7 Mio. v. Chr."],
  ["es", -500, "500 a. C."],
  ["es", -4_500_000_000, "4500 M a. C."],
  ["es", -1_700_000, "1,7 M a. C."],
  ["pt", -500, "500 a. C."],
  ["pt", -4_500_000_000, "4500 M a. C."],
  ["en", -1_700_000, "1.7M BCE"],
] as const)("%s writes and reads the year %i", (ui, year, text) => {
  languageStore.setState({ ui });
  expect(formatYear(year)).toBe(text);
  expect(parseYear(text)).toBe(year);
});

test.each([
  ["de", "17. Jahrhundert", { from: 1601, to: 1701 }],
  ["de", "5. Jh. v. Chr.", { from: -500, to: -400 }],
  ["de", "500-400 v. Chr.", { from: -500, to: -399 }],
  ["de", "1789 bis 1815", { from: 1789, to: 1816 }],
  ["es", "siglo XVII", { from: 1601, to: 1701 }],
  ["es", "siglo V a. C.", { from: -500, to: -400 }],
  ["es", "7 millones a. C.", { from: -7_000_000, to: -6_999_999 }],
  ["es", "1789 a 1815", { from: 1789, to: 1816 }],
  ["pt", "século XVI", { from: 1501, to: 1601 }],
  ["pt", "7 milhões a. C.", { from: -7_000_000, to: -6_999_999 }],
  ["pt", "2 mil milhões a. C.", { from: -2e9, to: 1 - 2e9 }],
  ["pt", "1789 até 1815", { from: 1789, to: 1816 }],
] as const)("%s reads %s", (ui, text, period) => {
  languageStore.setState({ ui });
  expect(parsePeriod(text)).toEqual(period);
});

test("every language has a catalog", () => {
  expect(Object.keys(CATALOGS)).toEqual([...LANGUAGES]);
});
