import { describe, expect, it } from "vitest";
import { makeNote } from "../../test/notes";
import { stepId } from "./list";

const notes = ["a", "b", "c", "d"].map((id) => makeNote(id, { id }));

describe("stepId", () => {
  it("moves and clamps at the ends", () => {
    expect(stepId(notes, "a", 1)).toBe("b");
    expect(stepId(notes, "b", -1)).toBe("a");
    expect(stepId(notes, "a", -1)).toBe("a");
    expect(stepId(notes, "d", 1)).toBe("d");
  });

  it("starts at the first or last note without a current one", () => {
    expect(stepId(notes, null, 1)).toBe("a");
    expect(stepId(notes, "gone", -1)).toBe("d");
  });

  it("returns null for an empty list", () => {
    expect(stepId([], null, 1)).toBeNull();
  });
});
