import type { Note, Relation } from "../src/lib/api";

export function makeNote(guid: string, over: Partial<Note> = {}): Note {
  return {
    id: `id-${guid}`,
    guid,
    type: "person",
    name: guid,
    known_for: "",
    summary: "",
    date_start: "1800",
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
    ...over,
  };
}

export function makeRelation(
  source: string,
  target: string,
  over: Partial<Relation> = {},
): Relation {
  return {
    source_id: `id-${source}`,
    source_guid: source,
    source_title: source,
    target_id: `id-${target}`,
    target_guid: target,
    target_title: target,
    description: "",
    important: false,
    one_way: false,
    translations: {},
    ...over,
  };
}
