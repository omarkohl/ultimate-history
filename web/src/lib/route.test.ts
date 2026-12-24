import { describe, expect, it } from "vitest";
import { isTimelineHash, noteHash, parseHash, TIMELINE_HASH } from "./route";

describe("route", () => {
  it("parses a note hash", () => {
    expect(parseHash("#/note/abc")).toEqual({ noteId: "abc" });
  });

  it("decodes and encodes ids", () => {
    expect(noteHash("a b/c")).toBe("#/note/a%20b%2Fc");
    expect(parseHash(noteHash("a b/c"))).toEqual({ noteId: "a b/c" });
  });

  it("returns no note for other hashes", () => {
    expect(parseHash("")).toEqual({ noteId: null });
    expect(parseHash("#/other")).toEqual({ noteId: null });
    expect(parseHash("#/note/")).toEqual({ noteId: null });
    expect(parseHash("#/note/%E0%A4%A")).toEqual({ noteId: null });
  });

  it("knows the timeline, also by its old name", () => {
    expect(isTimelineHash(TIMELINE_HASH)).toBe(true);
    expect(isTimelineHash("#/explore")).toBe(true);
    expect(isTimelineHash("#/note/abc")).toBe(false);
  });
});
