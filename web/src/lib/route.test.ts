import { describe, expect, it } from "vitest";
import { noteHash, parseHash, viewHash } from "./route";

describe("route", () => {
  it("has the same selected note in both views", () => {
    expect(parseHash(viewHash(false, "abc"))).toEqual({
      onTimeline: false,
      noteId: "abc",
    });
    expect(parseHash(viewHash(true, "abc"))).toEqual({
      onTimeline: true,
      noteId: "abc",
    });
  });

  it("works without a selected note", () => {
    expect(parseHash(viewHash(true, null))).toEqual({
      onTimeline: true,
      noteId: null,
    });
    expect(parseHash(viewHash(false, null))).toEqual({
      onTimeline: false,
      noteId: null,
    });
  });

  it("knows the timeline by its old name", () => {
    expect(parseHash("#/explore").onTimeline).toBe(true);
  });

  it("decodes and encodes ids", () => {
    expect(noteHash("a b/c")).toBe("#/note/a%20b%2Fc");
    expect(parseHash(noteHash("a b/c")).noteId).toBe("a b/c");
  });

  it.each(["", "#/other", "#/note/", "#/note/%E0%A4%A"])(
    "finds no note in %j",
    (hash) => {
      expect(parseHash(hash)).toEqual({ onTimeline: false, noteId: null });
    },
  );
});
