import { describe, expect, it } from "vitest";
import {
  actionNoteType,
  helpRows,
  isAction,
  resolveKey,
  type KeyInput,
} from "./keymap";

function key(k: string, extra: Partial<KeyInput> = {}): KeyInput {
  return {
    key: k,
    ctrl: false,
    alt: false,
    shift: false,
    typing: false,
    interactive: false,
    composing: false,
    ...extra,
  };
}

describe("resolveKey", () => {
  it.each([
    ["j", "next"],
    ["k", "prev"],
    ["1", "type-person"],
    ["2", "type-event"],
    ["3", "type-qa"],
    ["4", "type-cloze"],
    ["5", "type-period"],
    ["/", "filter"],
    ["?", "help"],
    ["e", "edit"],
    ["Enter", "edit"],
    ["r", "add-relation"],
    ["g", "graph"],
    ["n", "new-note"],
    ["a", "toggle-anki"],
    ["u", "undo"],
    ["v", "timeline"],
    ["l", "toggle-list"],
    ["h", "toggle-graph"],
    ["Escape", "cancel"],
  ])("plain %s is %s", (k, action) => {
    expect(resolveKey(key(k))).toBe(action);
  });

  it.each([
    ["k", "palette"],
    ["K", "palette"],
    ["s", "sync"],
    ["Enter", "save"],
  ])("Ctrl+%s is %s", (k, action) => {
    expect(resolveKey(key(k, { ctrl: true }))).toBe(action);
  });

  it("ignores plain keys while typing but keeps Ctrl and Escape", () => {
    expect(resolveKey(key("j", { typing: true }))).toBeNull();
    expect(resolveKey(key("/", { typing: true }))).toBeNull();
    expect(resolveKey(key("k", { typing: true, ctrl: true }))).toBe("palette");
    expect(resolveKey(key("Enter", { typing: true, ctrl: true }))).toBe("save");
    expect(resolveKey(key("Escape", { typing: true }))).toBe("cancel");
  });

  it("ignores unknown keys and Alt combinations", () => {
    expect(resolveKey(key("x"))).toBeNull();
    expect(resolveKey(key("j", { alt: true }))).toBeNull();
    expect(resolveKey(key("x", { ctrl: true }))).toBeNull();
  });
});

describe("resolveKey modifiers and targets", () => {
  it("leaves Enter and Space to focused links and buttons", () => {
    expect(resolveKey(key("Enter", { interactive: true }))).toBeNull();
    expect(resolveKey(key(" ", { interactive: true }))).toBeNull();
    expect(resolveKey(key("j", { interactive: true }))).toBe("next");
    expect(resolveKey(key("Enter", { interactive: true, ctrl: true }))).toBe(
      "save",
    );
  });

  it("ignores Shift except for ?", () => {
    expect(resolveKey(key("J", { shift: true }))).toBeNull();
    expect(resolveKey(key("K", { shift: true, ctrl: true }))).toBeNull();
    expect(resolveKey(key("?", { shift: true }))).toBe("help");
  });

  it("ignores keys during IME composition", () => {
    expect(resolveKey(key("j", { composing: true }))).toBeNull();
  });
});

describe("action helpers", () => {
  it("maps type actions to note types", () => {
    expect(actionNoteType("type-qa")).toBe("qa");
    expect(actionNoteType("next")).toBeNull();
  });

  it("recognises action ids", () => {
    expect(isAction("sync")).toBe(true);
    expect(isAction("nope")).toBe(false);
  });
});

describe("helpRows", () => {
  it("lists every binding with its keys and description", () => {
    const rows = helpRows();
    expect(rows).toContainEqual({
      keys: "Ctrl+K",
      description: "Jump to a note or run an action",
    });
    expect(rows).toContainEqual({
      keys: "1-5",
      description:
        "Show only a type, or all again (person, event, QA, cloze, period)",
    });
    expect(rows.every((r) => r.keys !== "" && r.description !== "")).toBe(true);
  });

  it("leaves out what is not allowed", () => {
    const rows = helpRows((action) => action !== "undo");
    expect(rows.map((r) => r.keys)).not.toContain("u");
  });
});
