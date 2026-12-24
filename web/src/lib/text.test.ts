import { describe, expect, it } from "vitest";
import { makeNote } from "../../test/notes";
import { plainText, titleOf, withoutCloze } from "./text";

describe("plainText", () => {
  it.each([
    ["Voyage of the <i>Test Ship</i>", "Voyage of the Test Ship"],
    ["A {{c1::hidden::hint}} word", "A hidden word"],
    ["Tom &amp; Test<br>line", "Tom & Test line"],
    ["Wars:<br><ul><li>one</li><li>two</li></ul>", "Wars: one two"],
    ["the &#x27;father&#x27; &#8211; &#39;so&#39;", "the 'father' – 'so'"],
    ["&#x110000; stays", "&#x110000; stays"],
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

describe("withoutCloze", () => {
  it("shows the answers and keeps the HTML", () => {
    expect(withoutCloze("<i>A</i> {{c1::hidden::hint}}<br>b")).toBe(
      "<i>A</i> hidden<br>b",
    );
  });
});
