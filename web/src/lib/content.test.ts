import { afterEach, expect, test, vi } from "vitest";
import { makeNote, makeRelation } from "../../test/notes";
import {
  englishLabel,
  localizeNotes,
  localizeRelations,
  parseTranslationField,
  translatedOf,
} from "./content";
import {
  createChangeset,
  emptyDraft,
  fieldLabel,
  fieldValue,
  isSingleLine,
  shownValue,
} from "./editor";
import { languageStore } from "./language";
import {
  createTranslationStore,
  placeKey,
  withTranslationGaps,
} from "./translations";

afterEach(() => {
  languageStore.setState({ ui: "en" });
});

const german = (texts: Record<string, string>) => ({
  translations: { de: { guid: "g", texts } },
});

const notes = [
  makeNote("Austria", german({ name: "Österreich", known_for: "" })),
  makeNote("Berlin", { known_for: "a city" }),
  makeNote("Zurich", german({ name: "Aarau" })),
  makeNote("Age", { type: "period", ...german({ name: "Ära" }) }),
];

test("a reader sees the translations, sorted by the names in the language", () => {
  const names = (language: "en" | "de" | "es") =>
    localizeNotes(notes, language).map((n) => n.name);
  expect(names("de")).toEqual(["Aarau", "Berlin", "Österreich", "Ära"]);
  expect(names("es")).toEqual(["Austria", "Berlin", "Zurich", "Age"]);
  expect(localizeNotes(notes, "en")).toBe(notes);
});

test("a relation names the notes in the language, for an editor with the English text", () => {
  const relations = [
    makeRelation("Austria", "Berlin", {
      description: "near",
      translations: { de: "nah" },
    }),
    makeRelation("Berlin", "Austria", { description: "far" }),
  ];
  const byGuid = new Map(localizeNotes(notes, "de").map((n) => [n.guid, n]));
  const [first, second] = localizeRelations(relations, byGuid, "de");
  expect(first).toMatchObject({
    source_title: "Österreich",
    target_title: "Berlin",
    description: "nah",
  });
  expect(second?.description).toBe("far");
  const [edited] = localizeRelations(relations, byGuid, "de", false);
  expect(edited).toMatchObject({
    source_title: "Österreich",
    description: "near",
  });
});

test("the translation of a field behaves like the field", () => {
  const field = "translations.de.name";
  expect(fieldLabel(field, "person")).toBe("Name (Deutsch)");
  expect(isSingleLine(field)).toBe(true);
  expect(notes.map((n) => fieldValue(n, field))).toContain("Österreich");
  expect(parseTranslationField("translations.xx.name")).toBeNull();
  expect(parseTranslationField("name")).toBeNull();
});

const place = (guid: string, field: string, target: string | null = null) => ({
  note_id: guid,
  guid,
  title: guid,
  field,
  target_id: target,
  target_guid: target,
  target_title: "",
});

test("missing and old translations are gaps of their notes", async () => {
  const fetchReport = vi.fn(() =>
    Promise.resolve({
      total: 3,
      missing: [place("a", "name"), place("a", "notes")],
      old: [place("b", "relation", "a")],
    }),
  );
  const store = createTranslationStore(fetchReport);
  await store.getState().load("de");
  expect(store.getState().old.has(placeKey("b", "relation", "a"))).toBe(true);
  const before = new Map([["a", new Set(["free-slots" as const])]]);
  const gaps = withTranslationGaps(before, store.getState());
  expect([...(gaps.get("a") ?? [])]).toEqual([
    "free-slots",
    "missing-translation",
  ]);
  expect([...(gaps.get("b") ?? [])]).toEqual(["old-translation"]);

  await store.getState().load(null);
  expect(store.getState().missing.size).toBe(0);
  expect(fetchReport).toHaveBeenCalledTimes(1);
});

test("a report that comes late or not at all changes nothing", async () => {
  const answers = [
    Promise.resolve({ total: 1, missing: [place("late", "name")], old: [] }),
    Promise.reject(new Error("offline")),
  ];
  const store = createTranslationStore(
    () => answers.shift() ?? Promise.reject(new Error("no answer")),
  );
  await Promise.all([store.getState().load("de"), store.getState().load("es")]);
  expect(store.getState()).toMatchObject({
    language: "es",
    missing: new Set(),
  });
});

test("a comparison is about the language that is not English", () => {
  expect(translatedOf("en", "es")).toBe("es");
  expect(translatedOf("de", "es")).toBe("de");
  expect(translatedOf("en", "en")).toBeNull();
});

test("only people with another language learn that a text is English", () => {
  expect(englishLabel("Name", "name")).toBe("Name");
  languageStore.setState({ ui: "es" });
  expect(englishLabel("Nombre", "name")).toBe("Nombre (English)");
  expect(englishLabel("Muerte", "date_end")).toBe("Muerte");
});

test("a new note has its dates in English, in whatever language they are typed", () => {
  languageStore.setState({ ui: "de" });
  const draft = emptyDraft("event");
  draft.fields.date_start = "15. März 44 v. Chr.";
  draft.fields.summary = "am 3. Mai";
  expect(createChangeset("event", draft, "new").ops[0]).toMatchObject({
    fields: { date_start: "15 March 44 BCE", summary: "am 3. Mai" },
  });
  expect(shownValue("date_start", "15 March 44 BCE")).toBe(
    "15. März 44 v. Chr.",
  );
  expect(shownValue("summary", "March 44")).toBe("March 44");
});
