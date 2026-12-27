import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, type APIRequestContext, type Page } from "@playwright/test";

export const PERIOD = "UH::Period::19th_Century";
export const REGION = "UH::Region::Europe";

/** The file of the note with this name, "" if there is none. */
export function noteFile(name: string): string {
  const notes = join(process.env.E2E_REPO ?? "", "src", "data", "notes");
  const marker = `"name": ${JSON.stringify(name)}`;
  return (
    readdirSync(notes)
      .filter((file) => file.endsWith(".json"))
      .map((file) => readFileSync(join(notes, file), "utf8"))
      .find((text) => text.includes(marker)) ?? ""
  );
}

interface Mail {
  From: { Address: string };
  To: { Address: string }[];
  ReplyTo: { Address: string }[];
  Text: string;
}

/** The e-mail with this subject, as Mailpit got it from the hosted app. */
export async function mailAbout(
  request: APIRequestContext,
  subject: string,
): Promise<Mail> {
  const mailpit = process.env.E2E_MAIL_URL ?? "";
  const query = encodeURIComponent(`subject:"${subject}"`);
  let id = "";
  await expect(async () => {
    const found = await request.get(`${mailpit}/api/v1/search?query=${query}`);
    const { messages } = (await found.json()) as { messages: { ID: string }[] };
    expect(messages).toHaveLength(1);
    id = messages[0]?.ID ?? "";
  }).toPass({ timeout: 10_000 });
  const mail = await request.get(`${mailpit}/api/v1/message/${id}`);
  return (await mail.json()) as Mail;
}

export interface Seeded {
  id: string;
  guid: string;
  version: string;
}

export async function seedPerson(
  request: APIRequestContext,
  name: string,
  tags: string[] = [PERIOD, REGION],
): Promise<Seeded> {
  const created = await request.post("/api/notes", {
    data: {
      type: "person",
      fields: {
        name,
        known_for: `${name} is only a test`,
        date_start: "1800",
        date_end: "1850",
      },
      tags,
    },
  });
  expect(created.ok(), await created.text()).toBe(true);
  const id = await idOf(request, name);
  expect(id).not.toBe("");
  const note = await request.get(`/api/notes/${id}`);
  const { guid, version } = (await note.json()) as Seeded;
  return { id, guid, version };
}

export async function seedQuestion(
  request: APIRequestContext,
  question: string,
  about: string,
): Promise<void> {
  const ops = [
    {
      op: "create_note",
      ref: "q",
      type: "qa",
      fields: { question, answer: "only a test" },
      tags: [PERIOD, REGION],
    },
    {
      op: "set_relation",
      source: { ref: "q" },
      target: { guid: about },
      description: "",
    },
  ];
  const created = await request.post("/api/changesets", { data: { ops } });
  expect(created.ok(), await created.text()).toBe(true);
}

async function idOf(request: APIRequestContext, name: string): Promise<string> {
  const found = await request.get(`/api/notes?q=${encodeURIComponent(name)}`);
  const notes = (await found.json()) as { id: string; title: string }[];
  return notes.find((n) => n.title === name)?.id ?? "";
}

/** Keys work only when the app has its data. */
export async function openApp(page: Page): Promise<void> {
  await page.goto("/");
  await expect(page.getByRole("button", { name: "Sync" })).toBeVisible();
  await expect(
    page.getByRole("button", { name: /^1 Persons \([1-9]/ }),
  ).toBeVisible();
}

export async function openThroughPalette(
  page: Page,
  name: string,
): Promise<void> {
  await openApp(page);
  await page.keyboard.press("Control+k");
  await page
    .getByRole("combobox", { name: "Search notes and actions" })
    .fill(name);
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { level: 2, name })).toBeVisible();
}

export async function spareTags(
  request: APIRequestContext,
  count: number,
): Promise<string[]> {
  const response = await request.get("/api/tags");
  const tags = (await response.json()) as { name: string }[];
  return tags
    .map((t) => t.name)
    .filter((t) => t !== PERIOD && t !== REGION)
    .slice(0, count);
}
