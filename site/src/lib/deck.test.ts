import { describe, expect, test } from "vitest";
import { linkBetween, parseDeck, storyOf, yearOf } from "./deck";

const FIELDS = [
  "Name",
  "Date of Birth",
  "Date of Death",
  "Related Person 1",
  "ID",
];
const EVENT_FIELDS = ["Name", "Start Date", "End Date", "Source & License"];

const model = (name: string, fields: string[]) => ({
  name: `Ultimate History | ${name}`,
  crowdanki_uuid: name,
  flds: fields.map((f) => ({ name: f })),
});

const deck = parseDeck({
  desc: "Learn.\n<b>Version: </b>1.2.3\n",
  note_models: [model("Person", FIELDS), model("Event", EVENT_FIELDS)],
  notes: [
    {
      note_model_uuid: "Person",
      fields: [
        "Joseph Haydn",
        "31 March 1732",
        "1809",
        "Ludwig van Beethoven (1770–1827): his &quot;best&quot; <i>student</i>",
        "haydn",
      ],
    },
    {
      note_model_uuid: "Person",
      fields: [
        "Ludwig van Beethoven",
        "c. 16 December 1770",
        "1827",
        "",
        "beethoven",
      ],
    },
    {
      note_model_uuid: "Event",
      fields: ["Battle of Waterloo", "18 June 1815", "", "A, B"],
    },
  ],
});

describe("yearOf", () => {
  test.each([
    ["1815", 1815],
    ["18 June 1815", 1815],
    ["c. 1760", 1760],
    ["44 BCE", -44],
    ["", null],
  ])("%s", (text, year) => {
    expect(yearOf(text)).toBe(year);
  });
});

describe("parseDeck", () => {
  test("reads the version, the notes by type and the number of links", () => {
    expect(deck.version).toBe("1.2.3");
    expect(deck.persons.map((n) => n.name)).toEqual([
      "Joseph Haydn",
      "Ludwig van Beethoven",
    ]);
    expect(deck.events[0]).toMatchObject({ start: 1815, end: 1815 });
    expect(deck.events[0]?.source).toBe("A, B");
    expect(deck.periods).toEqual([]);
    expect(deck.links).toBe(1);
  });
});

describe("linkBetween", () => {
  test("gives the sentence of the card as plain text", () => {
    expect(linkBetween(deck, "Joseph Haydn", "Ludwig van Beethoven")).toBe(
      'his "best" student',
    );
  });

  test("a link that is not in the deck stops the build", () => {
    expect(() =>
      linkBetween(deck, "Ludwig van Beethoven", "Joseph Haydn"),
    ).toThrow("Ludwig van Beethoven → Joseph Haydn");
  });
});

describe("storyOf", () => {
  const names = ["Joseph Haydn", "Ludwig van Beethoven"];
  const translations = {
    haydn: { name: "José Haydn", relations: { beethoven: "su <i>alumno</i>" } },
    beethoven: { name: "Luis", relations: {} },
  };
  const translationOf = (id: string) =>
    translations[id as keyof typeof translations];

  test("tells the links in English", () => {
    expect(storyOf(deck, names)).toEqual([
      { id: "haydn", name: "Joseph Haydn", dates: "1732–1809", link: null },
      {
        id: "beethoven",
        name: "Ludwig van Beethoven",
        dates: "1770–1827",
        link: 'his "best" student',
      },
    ]);
  });

  test("tells them in another language", () => {
    expect(storyOf(deck, names, translationOf)).toMatchObject([
      { name: "José Haydn", link: null },
      { name: "Luis", link: "su alumno" },
    ]);
  });

  test("a link without a translation stops the build", () => {
    expect(() => storyOf(deck, [...names].reverse(), translationOf)).toThrow(
      "Ludwig van Beethoven → Joseph Haydn",
    );
  });
});
