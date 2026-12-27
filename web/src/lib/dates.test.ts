import { expect, test } from "vitest";
import { formatDate, readDate } from "./dates";

test.each([
  ["18 June 1815", "18. Juni 1815", "18 de junio de 1815"],
  ["c. June 1815", "ca. Juni 1815", "c. junio de 1815"],
  ["15 March 44 BCE", "15. März 44 v. Chr.", "15 de marzo de 44 a. C."],
  ["c. 1,700,000 BCE", "ca. 1.700.000 v. Chr.", "c. 1 700 000 a. C."],
  ["1815", "1815", "1815"],
  ["", "", ""],
  ["soon", "soon", "soon"],
])("%s has the form of each language", (raw, german, spanish) => {
  expect(formatDate(raw, "en")).toBe(raw);
  expect(formatDate(raw, "de")).toBe(german);
  expect(formatDate(raw, "es").replaceAll("\u00a0", " ")).toBe(spanish);
});

test.each([
  "18 June 1815",
  "c. June 1815",
  "15 March 44 BCE",
  "c. 1,700,000 BCE",
  "10000 BCE",
  "1815",
  "",
])("%s is read back from each language and from English", (raw) => {
  for (const language of ["en", "de", "es", "pt"] as const) {
    expect(readDate(formatDate(raw, language), language)).toBe(raw);
    expect(readDate(raw, language)).toBe(raw);
  }
});

test("typed dates may differ in spaces and capitals, but not be guessed", () => {
  expect(readDate("26 de Abril de 121", "es")).toBe("26 April 121");
  expect(readDate("1 de março de 1500", "pt")).toBe("1 March 1500");
  expect(formatDate("c. March 44 BCE", "pt")).toBe("c. março de 44 a. C.");
  expect(readDate("500 a.C.", "es")).toBe("500 BCE");
  expect(readDate("3.märz 1900", "de")).toBe("3 March 1900");
  expect(readDate("1.70 v. Chr.", "de")).toBe("1.70 v. Chr.");
  expect(readDate("hacia 1900", "es")).toBe("hacia 1900");
});
