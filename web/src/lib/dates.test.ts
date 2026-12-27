import { expect, test } from "vitest";
import { formatDate } from "./dates";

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
