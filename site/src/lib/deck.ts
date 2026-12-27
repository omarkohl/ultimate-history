interface CrowdAnkiDeck {
  desc: string;
  note_models: {
    name: string;
    crowdanki_uuid: string;
    flds: { name: string }[];
  }[];
  notes: { note_model_uuid: string; fields: string[] }[];
}

export interface Entry {
  id: string;
  name: string;
  start: number | null;
  end: number | null;
  dates: string;
  source: string;
  relations: string[];
}

export interface Deck {
  version: string;
  persons: Entry[];
  events: Entry[];
  periods: Entry[];
  links: number;
}

const ENTITIES: Record<string, string> = {
  "&amp;": "&",
  "&quot;": '"',
  "&#39;": "'",
  "&lt;": "<",
  "&gt;": ">",
  "&nbsp;": " ",
};

const plain = (html: string) =>
  html
    .replace(/<[^>]*>/g, "")
    .replace(/&(?:amp|quot|#39|lt|gt|nbsp);/g, (e) => ENTITIES[e] ?? e);

export function yearOf(date: string): number | null {
  const match = /(\d+)( BCE)?$/.exec(date.trim());
  return match ? Number(match[1]) * (match[2] ? -1 : 1) : null;
}

export function parseDeck(raw: CrowdAnkiDeck): Deck {
  const models = new Map(raw.note_models.map((m) => [m.crowdanki_uuid, m]));
  const byType = new Map<string, Entry[]>();
  for (const note of raw.notes) {
    const model = models.get(note.note_model_uuid);
    if (!model) {
      throw new Error(`unknown note type ${note.note_model_uuid}`);
    }
    const fields = new Map(
      model.flds.map((f, i) => [f.name, note.fields[i] ?? ""]),
    );
    const get = (...names: string[]) =>
      names.map((n) => fields.get(n) ?? "").find((v) => v !== "") ?? "";
    const relations = [...fields]
      .filter(([name, value]) => name.startsWith("Related ") && value !== "")
      .map(([, value]) => plain(value));
    const start = yearOf(get("Date of Birth", "Start Date"));
    const end = yearOf(get("Date of Death", "End Date")) ?? start;
    const type = model.name.split("|").at(-1)?.trim() ?? "";
    const entries = byType.get(type) ?? [];
    byType.set(type, entries);
    entries.push({
      id: get("ID"),
      name: plain(get("Name")),
      start,
      end,
      dates: start === end ? String(start) : `${String(start)}–${String(end)}`,
      source: get("Source & License"),
      relations,
    });
  }
  const persons = byType.get("Person") ?? [];
  const events = byType.get("Event") ?? [];
  const periods = byType.get("Period") ?? [];
  return {
    version: /Version: <\/b>([^\s<]+)/.exec(raw.desc)?.[1] ?? "",
    persons,
    events,
    periods,
    links: [...persons, ...events, ...periods].flatMap((e) => e.relations)
      .length,
  };
}

export function findEntry(deck: Deck, name: string): Entry {
  const entry = [...deck.persons, ...deck.events, ...deck.periods].find(
    (e) => e.name === name,
  );
  if (!entry) {
    throw new Error(`not in the deck: ${name}`);
  }
  return entry;
}

/** What the card of `from` says about `to`. */
export function linkBetween(deck: Deck, from: string, to: string): string {
  const relation = findEntry(deck, from).relations.find((r) =>
    r.startsWith(`${to} (`),
  );
  const text = relation?.slice(relation.indexOf("): ") + 3);
  if (!text) {
    throw new Error(`no link in the deck: ${from} → ${to}`);
  }
  return text;
}

/** A file of `src/data/translations/`. */
export interface Translation {
  name: string;
  relations: Record<string, string>;
}

export interface Stop {
  id: string;
  name: string;
  dates: string;
  /** What the card of the stop before says about this one. */
  link: string | null;
}

/** The notes with these English names, in the language of the translations. */
export function storyOf(
  deck: Deck,
  names: string[],
  translationOf?: (id: string) => Translation,
): Stop[] {
  return names.map((english, i) => {
    const { id, name, dates } = findEntry(deck, english);
    const before = names[i - 1];
    if (!translationOf) {
      const link = before ? linkBetween(deck, before, english) : null;
      return { id, name, dates, link };
    }
    const link = before
      ? translationOf(findEntry(deck, before).id).relations[id]
      : null;
    if (link === undefined) {
      throw new Error(`no translated link: ${before ?? ""} → ${english}`);
    }
    return {
      id,
      name: plain(translationOf(id).name),
      dates,
      link: link && plain(link),
    };
  });
}
