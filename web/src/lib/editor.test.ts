import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import type { Note, NoteType } from "./api";
import {
  availableTags,
  createChangeset,
  deleteChangeset,
  draftOf,
  editedField,
  editFields,
  emptyDraft,
  errorsByField,
  fieldHint,
  fieldLabel,
  shorten,
  splitErrors,
  updateChangeset,
} from "./editor";
import { languageStore } from "./language";

function note(over: Partial<Note> = {}): Note {
  return {
    id: "id-a",
    guid: "a",
    type: "person",
    name: "Ada",
    known_for: "Maths",
    summary: "",
    date_start: "1815",
    date_end: "1852",
    picture: "",
    picture_alt: "",
    question: "",
    answer: "",
    text: "",
    notes: "",
    source_license: "",
    tags: ["UH::Region::Europe"],
    translations: {},
    version: "v1",
    ...over,
  };
}

describe("editedField", () => {
  it("is the text in the own language", () => {
    expect(editedField("name", "en")).toBe("name");
    expect(editedField("name", "es")).toBe("translations.es.name");
    expect(editedField("date_start", "es")).toBe("date_start");
  });
});

describe("editFields", () => {
  it("lists the fields of each type, then the common ones", () => {
    expect(editFields("person")).toEqual([
      "name",
      "known_for",
      "date_start",
      "date_end",
      "notes",
      "source_license",
    ]);
    expect(editFields("cloze")).toEqual(["text", "notes", "source_license"]);
  });

  it("labels fields for people", () => {
    expect(fieldLabel("known_for")).toBe("Known for");
    expect(fieldHint("date_end")).toContain("18 June 1815");
    expect(fieldHint("name")).toBeNull();
  });
});

describe("updateChangeset", () => {
  it("sends only changed fields with the version", () => {
    const draft = { ...draftOf(note()), fields: { ...draftOf(note()).fields } };
    draft.fields.known_for = "Poetry";
    expect(updateChangeset(note(), draft)).toEqual({
      actor: "local",
      dry_run: false,
      ops: [
        {
          op: "update_note",
          note: { guid: "a" },
          version: "v1",
          fields: { known_for: "Poetry" },
        },
      ],
    });
  });

  it("sends the full tag list only when tags changed", () => {
    const draft = draftOf(note());
    draft.tags = [...draft.tags, "UH::Period::19th_Century"];
    const op = updateChangeset(note(), draft)?.ops[0];
    expect(op).toMatchObject({
      tags: ["UH::Region::Europe", "UH::Period::19th_Century"],
      fields: {},
    });
  });

  it("trims whitespace and returns null without changes", () => {
    const draft = draftOf(note());
    draft.fields.name = "  Ada ";
    expect(updateChangeset(note(), draft)).toBeNull();
  });

  it("uses a given base version", () => {
    const draft = draftOf(note());
    draft.fields.name = "Bob";
    const op = updateChangeset(note(), draft, "old")?.ops[0];
    expect(op).toMatchObject({ version: "old" });
  });
});

describe("createChangeset", () => {
  it("creates a note with trimmed non-empty fields", () => {
    const draft = emptyDraft("event");
    draft.fields.name = " Battle ";
    draft.fields.summary = "";
    draft.tags = ["UH::Region::Europe"];
    expect(createChangeset("event", draft, "new1").ops).toEqual([
      {
        op: "create_note",
        ref: "new1",
        type: "event",
        fields: { name: "Battle" },
        tags: ["UH::Region::Europe"],
      },
    ]);
  });

  it("relates a new card to the note that it is about", () => {
    const draft = emptyDraft("qa", ["UH::Region::Europe"]);
    expect(draft.tags).toEqual(["UH::Region::Europe"]);
    expect(createChangeset("qa", draft, "new1", "a").ops[1]).toEqual({
      op: "set_relation",
      source: { ref: "new1" },
      target: { guid: "a" },
      description: "",
    });
  });

  it("has the texts in the language of the app, and errors at their fields", () => {
    languageStore.setState({ ui: "es" });
    const draft = emptyDraft("event");
    draft.fields.name = "Batalla";
    draft.fields.date_start = "3 de mayo de 1815";
    expect(createChangeset("event", draft, "new1").ops[0]).toMatchObject({
      fields: { date_start: "3 May 1815" },
      translations: { es: { name: "Batalla" } },
    });
    languageStore.setState({ ui: "en" });
    const error = {
      op: 0,
      field: "translations.es.name",
      code: "whitespace",
      message: "bad",
      guid: "",
    };
    expect(splitErrors([error], ["name"]).byField).toEqual({ name: ["bad"] });
  });

  it("starts with every editable field empty", () => {
    expect(Object.keys(emptyDraft("qa").fields)).toEqual(editFields("qa"));
  });
});

describe("deleteChangeset", () => {
  it("passes the version and force", () => {
    expect(deleteChangeset(note(), true).ops).toEqual([
      { op: "delete_note", note: { guid: "a" }, version: "v1", force: true },
    ]);
  });
});

describe("errorsByField", () => {
  it("groups messages by field and drops the fields. prefix", () => {
    const grouped = errorsByField([
      { op: 0, field: "fields.name", code: "x", message: "m1" },
      { op: 0, field: "name", code: "x", message: "m2" },
      { op: 0, field: "tags", code: "x", message: "m3" },
      { op: null, field: "", code: "network", message: "m4" },
    ]);
    expect(grouped).toEqual({
      name: ["m1", "m2"],
      tags: ["m3"],
      "": ["m4"],
    });
  });
});

describe("availableTags", () => {
  const vocab = [
    { name: "UH::Region::Europe", description: "", names: {} },
    { name: "UH::Region::Asia", description: "", names: {} },
  ];
  it("leaves out chosen tags", () => {
    expect(availableTags(vocab, ["UH::Region::Asia"])).toEqual([
      "UH::Region::Europe",
    ]);
  });
});

describe("splitErrors", () => {
  const errs = [
    { op: 0, field: "fields.name", code: "x", message: "on name" },
    { op: 0, field: "version", code: "version_conflict", message: "changed" },
    { op: null, field: "", code: "network", message: "offline" },
    { op: 0, field: "tags", code: "x", message: "on tags" },
  ];
  it("keeps messages of shown fields and returns the rest as general", () => {
    expect(splitErrors(errs, ["name", "tags"])).toEqual({
      byField: { name: ["on name"], tags: ["on tags"] },
      general: ["changed", "offline"],
    });
  });
});

describe("splitErrors conflicts of other saves", () => {
  it("keeps a conflict general when no editor save is meant", () => {
    const conflict = {
      op: 0,
      field: "version",
      code: "version_conflict",
      message: "changed",
    };
    expect(splitErrors([conflict], ["name", "tags"])).toEqual({
      byField: {},
      general: ["changed"],
    });
  });
});

describe("shorten", () => {
  it("cuts long text with an ellipsis", () => {
    expect(shorten("abcdef", 4)).toBe("abc…");
    expect(shorten("abc", 4)).toBe("abc");
  });
});

describe("fieldLabel", () => {
  it("names the dates of a person birth and death", () => {
    expect(fieldLabel("date_start", "person")).toBe("Birth");
    expect(fieldLabel("date_end", "person")).toBe("Death");
    expect(fieldLabel("date_start", "event")).toBe("Start date");
    expect(fieldLabel("notes", "person")).toBe("Notes");
  });
});

describe("field table", () => {
  it("matches FIELDS in uh/changeset.py", () => {
    const source = readFileSync(
      new URL("../../../uh/changeset.py", import.meta.url),
      "utf8",
    );
    const block = /^FIELDS[^=]*= \{([^}]*)\}/m.exec(source)?.[1] ?? "";
    const common = /^COMMON_FIELDS = \(([^)]*)\)/m.exec(source)?.[1] ?? "";
    const names = (s: string) =>
      [...s.matchAll(/"(\w+)"/g)].map((m) => m[1] ?? "");
    const expected: Record<string, string[]> = Object.fromEntries(
      [...block.matchAll(/"(\w+)": \(([^)]*)\)/g)].map(
        (m) => [m[1] ?? "", [...names(m[2] ?? ""), ...names(common)]] as const,
      ),
    );
    expect(Object.keys(expected)).toHaveLength(5);
    for (const [type, fields] of Object.entries(expected)) {
      expect(editFields(type as NoteType)).toEqual(fields);
    }
  });
});
