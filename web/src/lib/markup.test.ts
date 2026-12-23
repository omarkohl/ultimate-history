import { describe, expect, it } from "vitest";
import { toHtml, toSimple } from "./markup";

describe("toSimple and toHtml", () => {
  it.each([
    ["", ""],
    ["plain text; a < b &amp; c", "plain text; a < b &amp; c"],
    ["one<br><br>two", "one\n\ntwo"],
    ["the <i>Principia</i>", "the *Principia*"],
    ["<b>Berlin</b> and <i>Rome</i>", "**Berlin** and *Rome*"],
    [
      'Image: <a href="https://en.wikipedia.org/wiki/A#/media/File:A_(3x4_cropped).jpg">Wikipedia</a> (Public domain)',
      "Image: [Wikipedia](https://en.wikipedia.org/wiki/A#/media/File:A_(3x4_cropped).jpg) (Public domain)",
    ],
    ["a <em>word</em> stays", "a <em>word</em> stays"],
    ["a<br/>b <i>c<br>d</i>", "a<br/>b <i>c\nd</i>"],
    ["{{c1::Rome}}<br>x", "{{c1::Rome}}\nx"],
  ])("shows %j as %j and gives the same HTML back", (html, simple) => {
    expect(toSimple(html)).toBe(simple);
    expect(toHtml(simple)).toBe(html);
  });

  it.each(["raw\nline break", "2 *stars* here", "[x](https://example.org)"])(
    "refuses HTML that would change on the way back: %j",
    (html) => {
      expect(toSimple(html)).toBeNull();
    },
  );

  it("leaves single stars and other brackets alone", () => {
    expect(toHtml("5 * 3 * 2 = 30 [sic] (c. 1820)")).toBe(
      "5 * 3 * 2 = 30 [sic] (c. 1820)",
    );
  });

  it("does not make links to anything but web pages", () => {
    expect(toHtml("[x](javascript:alert(1))")).toBe("[x](javascript:alert(1))");
  });
});
