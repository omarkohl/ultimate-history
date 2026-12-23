import { describe, expect, it } from "vitest";
import { makeNote } from "../../test/notes";
import { plainText, readableText, titleOf } from "./text";

describe("plainText", () => {
  it.each([
    ["Voyage of the <i>Test Ship</i>", "Voyage of the Test Ship"],
    ["A {{c1::hidden::hint}} word", "A hidden word"],
    ["Tom &amp; Test<br>line", "Tom & Test line"],
    ["1 < 2 and 3 > 2", "1 < 2 and 3 > 2"],
  ])("turns %s into %s", (html, text) => {
    expect(plainText(html)).toBe(text);
  });
});

describe("titleOf", () => {
  it("uses the name, the question or the text", () => {
    expect(titleOf(makeNote("p", { name: "<i>Name</i>" }))).toBe("Name");
    expect(titleOf(makeNote("q", { name: "", question: "Who?" }))).toBe("Who?");
    expect(titleOf(makeNote("c", { name: "", text: "{{c1::x}}" }))).toBe("x");
  });
});

describe("readableText", () => {
  it("keeps the line breaks of HTML fields", () => {
    expect(readableText("one<br>two &amp; <i>three</i>")).toBe(
      "one\ntwo & three",
    );
  });
});
