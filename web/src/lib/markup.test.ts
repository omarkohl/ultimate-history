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
    [
      "Cities:<ul><li>{{c1::Rome}}</li><li><i>Bonn</i></li></ul>",
      "Cities:\n- {{c1::Rome}}\n- *Bonn*",
    ],
    [
      "First:<br><ol><li>one</li><li>two</li></ol><br>Then",
      "First:\n\n1. one\n2. two\n\nThen",
    ],
    ["<ul><li>one</li></ul>Then", "- one\nThen"],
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

  it("keeps the HTML of lists that have no simple form", () => {
    const nested = "<ul><li>a<br>b</li></ul>";
    expect(toHtml(toSimple(nested) ?? nested)).toBe(nested);
  });

  it("leaves single stars and other brackets alone", () => {
    expect(toHtml("5 * 3 * 2 = 30 [sic] (c. 1820)")).toBe(
      "5 * 3 * 2 = 30 [sic] (c. 1820)",
    );
  });

  it("does not make links to anything but web pages", () => {
    expect(toHtml("[x](javascript:alert(1))")).toBe("[x](javascript:alert(1))");
  });
});
