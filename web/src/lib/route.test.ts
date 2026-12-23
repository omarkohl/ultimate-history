import { describe, expect, it } from "vitest";
import { exploreHash, noteHash, parseExplore, parseHash } from "./route";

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
});

describe("explore route", () => {
  it("opens the own timeline by default and the libraries by name", () => {
    expect(parseExplore("#/explore")).toBe("timeline");
    expect(parseExplore(exploreHash("timeline"))).toBe("timeline");
    expect(parseExplore(exploreHash("flow"))).toBe("flow");
    expect(parseExplore(exploreHash("cytoscape"))).toBe("cytoscape");
  });

  it("is off for other hashes", () => {
    expect(parseExplore("#/explore/other")).toBeNull();
    expect(parseExplore("#/note/x")).toBeNull();
    expect(parseExplore("")).toBeNull();
  });
});
