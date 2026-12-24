import { describe, expect, it } from "vitest";
import { clozeProblem, hide } from "./cloze";

describe("hide", () => {
  const select = (text: string, part: string) => {
    const start = text.indexOf(part);
    return [text, start, start + part.length] as const;
  };

  it("gives each new part the next number", () => {
    const first = hide(...select("Rome and Bonn", "Rome"), true);
    expect(first.text).toBe("{{c1::Rome}} and Bonn");
    expect(hide(...select(first.text, "Bonn"), true).text).toBe(
      "{{c1::Rome}} and {{c2::Bonn}}",
    );
  });

  it("can use the last number again, for parts on one card", () => {
    const text = "{{c1::a}} {{c2::b}} c";
    expect(hide(text, 20, 21, false).text).toBe(
      "{{c1::a}} {{c2::b}} {{c2::c}}",
    );
    expect(hide("a", 0, 1, false).text).toBe("{{c1::a}}");
  });

  it("leaves spaces at the ends of the selection outside", () => {
    expect(hide("in Rome now", 2, 8, true).text).toBe("in {{c1::Rome}} now");
  });

  it("without a selection puts the cursor where the answer goes", () => {
    const { text, start, end } = hide("in  now", 3, 3, true);
    expect(text).toBe("in {{c1::}} now");
    expect(text.slice(0, start)).toBe("in {{c1::");
    expect(end).toBe(start);
  });

  it("keeps the answer selected", () => {
    const { text, start, end } = hide("Rome", 0, 4, true);
    expect(text.slice(start, end)).toBe("Rome");
  });
});

describe("clozeProblem", () => {
  it.each([
    "{{c1::Rome}}",
    "{{c1::Rome::city}} and {{c2::two<br>lines}}",
    "{{c2::a}} {{c2::b}}",
  ])("accepts %j", (text) => {
    expect(clozeProblem(text)).toBeNull();
  });

  it.each([
    ["Rome", /at least one/],
    ["{{c1::Rome", /not closed/],
    ["{{c1::Rome}", /not closed/],
    ["c1::Rome}} {{c1::a}}", /no \{\{/],
    ["{{c1:Rome}}", /two colons/],
    ["{{Rome}}", /number/],
    ["{{c0::Rome}}", /number/],
    ["{{c1::}}", /empty/],
    ["{{c1:: ::hint}}", /empty/],
    ["{{c1::a {{c2::b}} c}}", /inside another/],
  ])("explains what is wrong with %j", (text, problem) => {
    expect(clozeProblem(text)).toMatch(problem);
  });
});
