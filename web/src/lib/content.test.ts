import { expect, test, vi } from "vitest";
import { makeNote, makeRelation } from "../../test/notes";
import {
  localizeNotes,
  localizeRelations,
  parseTranslationField,
} from "./content";
import { fieldLabel, fieldValue, isSingleLine } from "./editor";
import {
  createTranslationStore,
  placeKey,
  withTranslationGaps,
} from "./translations";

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
