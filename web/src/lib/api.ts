import type { Language } from "./language";
import type { components } from "./api-types";
import { localized } from "./messages";

export type Status = components["schemas"]["StatusOut"];
export type Session = components["schemas"]["SessionOut"];
export type Snapshot = components["schemas"]["SnapshotOut"];
export type Note = components["schemas"]["NoteOut"];
export type Relation = components["schemas"]["RelationOut"];
export type NoteType = Note["type"];
type FullChangeset = components["schemas"]["Changeset"];
type Added = "translations" | "checked" | "guids" | "alt_translations";
/** The server has a default for these, but the generated types require them. */
type WithDefaults<Op> = Op extends unknown
  ? Omit<Op, Added> & Partial<Pick<Op, Added & keyof Op>>
  : never;
export type ChangesetOp = WithDefaults<FullChangeset["ops"][number]>;
export type Changeset = Omit<FullChangeset, "ops"> & { ops: ChangesetOp[] };
export type ChangesetResult = Omit<
  components["schemas"]["ResultOut"],
  "inverse"
> & { inverse: Changeset };
export type AnkiCards = components["schemas"]["CardsOut"];
export type ApiErrorItem = components["schemas"]["ErrorOut"];

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly errors: ApiErrorItem[] = [],
  ) {
    super(`API request failed with HTTP ${String(status)}`);
  }
}

async function failure(response: Response): Promise<ApiError> {
  try {
    const body = (await response.json()) as Partial<
      components["schemas"]["ErrorsOut"]
    >;
    return new ApiError(response.status, localized(body.errors ?? []));
  } catch {
    return new ApiError(response.status);
  }
}

export async function getStatus(
  fetchFn: typeof fetch = fetch,
): Promise<Status> {
  const response = await fetchFn("/api/status");
  if (!response.ok) {
    throw new ApiError(response.status);
  }
  return (await response.json()) as Status;
}

export async function getSession(
  fetchFn: typeof fetch = fetch,
): Promise<Session> {
  const response = await fetchFn("/api/session");
  if (!response.ok) {
    throw await failure(response);
  }
  return (await response.json()) as Session;
}

export async function postLogout(fetchFn: typeof fetch = fetch): Promise<void> {
  const response = await fetchFn("/auth/logout", { method: "POST" });
  if (!response.ok) {
    throw await failure(response);
  }
}

export async function getSnapshot(
  fetchFn: typeof fetch = fetch,
): Promise<Snapshot> {
  const response = await fetchFn("/api/snapshot");
  if (!response.ok) {
    throw await failure(response);
  }
  return (await response.json()) as Snapshot;
}

export async function getCards(
  id: string,
  language: Language,
  fetchFn: typeof fetch = fetch,
): Promise<AnkiCards> {
  const query = language === "en" ? "" : `?language=${language}`;
  const response = await fetchFn(`/api/notes/${id}/cards${query}`);
  if (!response.ok) {
    throw await failure(response);
  }
  return (await response.json()) as AnkiCards;
}

export type TranslationReport = components["schemas"]["TranslationsOut"];

export async function getTranslations(
  language: string,
  fetchFn: typeof fetch = fetch,
): Promise<TranslationReport> {
  const response = await fetchFn(`/api/translations/${language}`);
  if (!response.ok) {
    throw await failure(response);
  }
  return (await response.json()) as TranslationReport;
}

export async function postChangeset(
  changeset: Changeset,
  fetchFn: typeof fetch = fetch,
): Promise<ChangesetResult> {
  const response = await fetchFn("/api/changesets", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(changeset),
  });
  if (!response.ok) {
    throw await failure(response);
  }
  return (await response.json()) as ChangesetResult;
}

export async function postSync(
  fetchFn: typeof fetch = fetch,
): Promise<components["schemas"]["SyncOut"]> {
  const response = await fetchFn("/api/sync", { method: "POST" });
  if (!response.ok) {
    throw await failure(response);
  }
  return (await response.json()) as components["schemas"]["SyncOut"];
}

export type FeedbackMessage = components["schemas"]["FeedbackOut"];

export type NewFeedback = components["schemas"]["FeedbackIn"];

export async function postFeedback(
  feedback: NewFeedback,
  fetchFn: typeof fetch = fetch,
): Promise<void> {
  const response = await fetchFn("/api/feedback", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(feedback),
  });
  if (!response.ok) {
    throw await failure(response);
  }
}

export async function getFeedback(
  fetchFn: typeof fetch = fetch,
): Promise<FeedbackMessage[]> {
  const response = await fetchFn("/api/feedback");
  if (!response.ok) {
    throw await failure(response);
  }
  return (await response.json()) as FeedbackMessage[];
}

export async function deleteFeedback(
  ids: number[],
  fetchFn: typeof fetch = fetch,
): Promise<void> {
  const response = await fetchFn("/api/feedback/delete", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ids }),
  });
  if (!response.ok) {
    throw await failure(response);
  }
}

export type Draft = components["schemas"]["DraftOut"];
export type DraftAction =
  "discard" | "keep" | "publish" | "send" | "take-back" | "dismiss";
export type Review = components["schemas"]["ReviewOut"];
export type Decision = components["schemas"]["DecisionIn"];
export type DraftChange = components["schemas"]["ChangeOut"];

export async function getDraft(fetchFn: typeof fetch = fetch): Promise<Draft> {
  const response = await fetchFn("/api/draft");
  if (!response.ok) {
    throw await failure(response);
  }
  return (await response.json()) as Draft;
}

export async function postDraft(
  action: DraftAction,
  body: { keys: string[] } | { message: string } | null,
  fetchFn: typeof fetch = fetch,
): Promise<void> {
  const response = await fetchFn(`/api/draft/${action}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body ?? {}),
  });
  if (!response.ok) {
    throw await failure(response);
  }
}

export async function getReviews(
  fetchFn: typeof fetch = fetch,
): Promise<Review[]> {
  const response = await fetchFn("/api/reviews");
  if (!response.ok) {
    throw await failure(response);
  }
  return (await response.json()) as Review[];
}

export async function postReview(
  person: number,
  decision: Decision,
  fetchFn: typeof fetch = fetch,
): Promise<void> {
  const response = await fetchFn(`/api/reviews/${String(person)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(decision),
  });
  if (!response.ok) {
    throw await failure(response);
  }
}

export async function postPicture(
  id: string,
  file: File,
  fetchFn: typeof fetch = fetch,
): Promise<ChangesetResult> {
  const body = new FormData();
  body.append("file", file);
  const response = await fetchFn(`/api/notes/${id}/picture`, {
    method: "POST",
    body,
  });
  if (!response.ok) {
    throw await failure(response);
  }
  return (await response.json()) as ChangesetResult;
}

interface EventSourceLike {
  onmessage: ((this: never, event: MessageEvent<string>) => unknown) | null;
  onopen: ((this: never, event: Event) => unknown) | null;
  onerror: ((this: never, event: Event) => unknown) | null;
  close: () => void;
}

export function subscribeRevisions(
  onRevision: (revision: number) => void,
  onConnection: (up: boolean) => void,
  open: (url: string) => EventSourceLike = (url) => new EventSource(url),
): () => void {
  const source = open("/api/events");
  source.onopen = () => {
    onConnection(true);
  };
  source.onerror = () => {
    onConnection(false);
  };
  source.onmessage = (event) => {
    try {
      const { revision } = JSON.parse(event.data) as { revision: number };
      onRevision(revision);
    } catch {
      onConnection(false);
    }
  };
  return () => {
    source.close();
  };
}
