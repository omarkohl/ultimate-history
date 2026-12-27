import { languageStore, type Language } from "./language";

export const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/** The form of the data: groups are "c. ", day, month, year, " BCE". */
export const DATE = new RegExp(
  `^(c\\. )?(?:(?:(\\d{1,2}) )?(${MONTHS.join("|")}) )?([1-9]\\d{0,2}(?:,\\d{3})+|[1-9]\\d*)( BCE)?$`,
);

interface Style {
  months: string[];
  estimated: string;
  day: string;
  month: string;
  bce: string;
  thousands: string;
}

const STYLES: Record<Exclude<Language, "en">, Style> = {
  de: {
    months: [
      "Januar",
      "Februar",
      "März",
      "April",
      "Mai",
      "Juni",
      "Juli",
      "August",
      "September",
      "Oktober",
      "November",
      "Dezember",
    ],
    estimated: "ca. ",
    day: ". ",
    month: " ",
    bce: " v. Chr.",
    thousands: ".",
  },
  es: {
    months: [
      "enero",
      "febrero",
      "marzo",
      "abril",
      "mayo",
      "junio",
      "julio",
      "agosto",
      "septiembre",
      "octubre",
      "noviembre",
      "diciembre",
    ],
    estimated: "c. ",
    day: " de ",
    month: " de ",
    bce: " a. C.",
    thousands: "\u00a0",
  },
  pt: {
    months: [
      "janeiro",
      "fevereiro",
      "março",
      "abril",
      "maio",
      "junho",
      "julho",
      "agosto",
      "setembro",
      "outubro",
      "novembro",
      "dezembro",
    ],
    estimated: "c. ",
    day: " de ",
    month: " de ",
    bce: " a. C.",
    thousands: "\u00a0",
  },
};

/** A date of the data as people write it; the decks use the same forms. */
export function formatDate(raw: string, language: Language): string {
  const m = DATE.exec(raw);
  if (!m || language === "en") {
    return raw;
  }
  const style = STYLES[language];
  const [, estimated, day, month, digits = "", bce] = m;
  const name = style.months[MONTHS.indexOf(month ?? "")];
  return [
    estimated && style.estimated,
    day && `${day}${style.day}`,
    name && `${name}${style.month}`,
    digits.replaceAll(",", style.thousands),
    bce && style.bce,
  ]
    .filter(Boolean)
    .join("");
}

const TYPED =
  /^(?:(ca?\.) *)?(?:(?:(\d{1,2})(?:\.| de\b)? *)?(\p{L}+)(?: de)? +)?(\d{1,3}(?:[ .]\d{3})+|\d+)( *(?:v\. *chr\.|a\. *c\.))?$/iu;

/** The form of the data for a date in a language; other text stays, and the server refuses it. */
export function readDate(text: string, language: Language): string {
  const typed = text.replaceAll("\u00a0", " ").trim();
  const m = TYPED.exec(typed);
  if (!m || language === "en" || DATE.test(typed)) {
    return text;
  }
  const [, estimated, day, name, digits = "", bce] = m;
  const month = STYLES[language].months.findIndex(
    (own) => own.toLowerCase() === name?.toLowerCase(),
  );
  if (name !== undefined && month === -1) {
    return text;
  }
  return [
    estimated && "c. ",
    day && `${day} `,
    name && `${MONTHS[month] ?? ""} `,
    digits.replaceAll(/[ .]/g, ","),
    bce && " BCE",
  ]
    .filter(Boolean)
    .join("");
}

export const showDate = (raw: string) =>
  formatDate(raw, languageStore.getState().ui);

export const dateRange = (n: { date_start: string; date_end: string }) =>
  [n.date_start, n.date_end]
    .filter((d) => d !== "")
    .map(showDate)
    .join("–");
