import { describe, expect, it } from "vitest";
import type { Note } from "./api";
import { paletteEntries, searchPalette, type PaletteAction } from "./search";

const actions: PaletteAction[] = [
  { id: "sync", label: "Sync with Anki" },
  { id: "help", label: "Show keyboard help" },
];

function note(id: string, name: string, type: Note["type"] = "person"): Note {
  return {
    id,
    guid: id,
    type,
    name,
    known_for: "",
    summary: "",
    date_start: "",
    date_end: "",
    picture: "",
    picture_alt: "",
    question: "",
    answer: "",
    text: "",
    notes: "",
    source_license: "",
    tags: [],
    translations: {},
    version: "v",
  };
}

describe("searchPalette", () => {
  const entries = paletteEntries(
    [note("a", "Napoleon Bonaparte"), note("b", "Battle of Waterloo", "event")],
    actions,
  );

  it("finds notes fuzzily", () => {
    const hits = searchPalette(entries, "napolon");
    expect(hits[0]).toMatchObject({ kind: "note", id: "a" });
  });

  it("finds actions", () => {
    expect(searchPalette(entries, "sync")[0]).toMatchObject({
      kind: "action",
      id: "sync",
    });
  });

  it("lists everything for an empty query, actions first", () => {
    const hits = searchPalette(entries, "");
    expect(hits.map((h) => h.id)).toEqual(["sync", "help", "a", "b"]);
  });

  it("limits the number of hits", () => {
    expect(searchPalette(entries, "", 2)).toHaveLength(2);
  });
});
