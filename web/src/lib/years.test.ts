import { describe, expect, it } from "vitest";
import { parsePeriod, parseYear } from "./years";

describe("parseYear", () => {
  it.each([
    ["1815", 1815],
    [" 44 bce ", -44],
    ["44 BC", -44],
    ["10,000 BCE", -10_000],
    ["7 million BCE", -7_000_000],
    ["4.6 billion", -4_600_000_000],
    ["66M", -66_000_000],
    ["0", null],
    ["", null],
    ["soon", null],
  ])("reads %j", (text, year) => {
    expect(parseYear(text)).toBe(year);
  });
});

describe("parsePeriod", () => {
  it.each([
    ["1848", { from: 1848, to: 1849 }],
    ["1789-1815", { from: 1789, to: 1816 }],
    ["1789 – 1815", { from: 1789, to: 1816 }],
    ["1815 to 1789", { from: 1789, to: 1816 }],
    ["500-400 BCE", { from: -500, to: -399 }],
    ["100 BCE - 100", { from: -100, to: 101 }],
    ["17th century", { from: 1601, to: 1701 }],
    ["1st cent", { from: 1, to: 101 }],
    ["5th century BCE", { from: -500, to: -400 }],
    ["1789-", null],
    ["Louis 14", null],
  ])("reads %j", (text, period) => {
    expect(parsePeriod(text)).toEqual(period);
  });
});
