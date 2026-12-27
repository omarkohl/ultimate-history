import { describe, expect, it } from "vitest";
import {
  getCards,
  ApiError,
  getSnapshot,
  getStatus,
  postChangeset,
  postPicture,
  postSync,
  subscribeRevisions,
} from "./api";

function stubFetch(status: number, body: unknown): typeof fetch {
  return () =>
    Promise.resolve(
      new Response(JSON.stringify(body), {
        status,
        headers: { "Content-Type": "application/json" },
      }),
    );
}

describe("getStatus", () => {
  it("returns the parsed status", async () => {
    const status = {
      revision: 3,
      files_valid: true,
      errors: [],
      last_sync: null,
    };

    expect(await getStatus(stubFetch(200, status))).toEqual(status);
  });

  it("throws an ApiError with the HTTP status on failure", async () => {
    const error = await getStatus(stubFetch(503, {})).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).status).toBe(503);
  });
});

describe("getSnapshot", () => {
  it("returns the parsed snapshot", async () => {
    const snapshot = { revision: 2, notes: [], relations: [], tags: [] };

    expect(await getSnapshot(stubFetch(200, snapshot))).toEqual(snapshot);
  });

  it("throws an ApiError without errors when the body is not JSON", async () => {
    const fetchFn: typeof fetch = () =>
      Promise.resolve(new Response("boom", { status: 500 }));

    const error = await getSnapshot(fetchFn).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiError);
    expect((error as ApiError).errors).toEqual([]);
  });
});

describe("postChangeset", () => {
  const changeset = { actor: "local", dry_run: false, ops: [] };

  it("returns the result", async () => {
    const result = { revision: 5 };

    expect(await postChangeset(changeset, stubFetch(200, result))).toEqual(
      result,
    );
  });

  it("carries the server errors on refusal", async () => {
    const errors = [{ op: 0, field: "name", code: "empty", message: "no" }];

    const error = await postChangeset(
      changeset,
      stubFetch(422, { errors }),
    ).catch((e: unknown) => e);

    expect((error as ApiError).status).toBe(422);
    expect((error as ApiError).errors).toEqual(errors);
  });
});

describe("getCards", () => {
  it("asks for the cards of the note", async () => {
    const body = { css: "", cards: [] };
    const seen: string[] = [];
    const fetchFn = (url: RequestInfo | URL) => {
      seen.push(url as string);
      return Promise.resolve(Response.json(body));
    };
    expect(await getCards("abc", "en", fetchFn)).toEqual(body);
    await getCards("abc", "de", fetchFn);
    expect(seen).toEqual([
      "/api/notes/abc/cards",
      "/api/notes/abc/cards?language=de",
    ]);
  });

  it("carries the server error of a bad template", async () => {
    const errors = [{ code: "bad_template", message: "no field", field: "" }];
    const fetchFn = () =>
      Promise.resolve(Response.json({ errors }, { status: 409 }));
    await expect(getCards("abc", "en", fetchFn)).rejects.toMatchObject({
      status: 409,
      errors,
    });
  });
});

describe("postPicture", () => {
  it("sends the file as multipart to the note", async () => {
    const seen: { url: string; body: FormData }[] = [];
    const fetchFn: typeof fetch = (url, init) => {
      seen.push({ url: url as string, body: init?.body as FormData });
      return Promise.resolve(Response.json({ revision: 4 }));
    };
    const png = new File(["x"], "a.png", { type: "image/png" });

    const result = await postPicture("abc", png, fetchFn);

    expect(result).toEqual({ revision: 4 });
    expect(seen[0]?.url).toBe("/api/notes/abc/picture");
    expect((seen[0]?.body.get("file") as File).name).toBe("a.png");
  });

  it("carries the server errors on refusal", async () => {
    const errors = [
      { op: 0, field: "file", code: "bad_upload", message: "no" },
    ];

    const error = await postPicture(
      "abc",
      new File(["x"], "a.png"),
      stubFetch(422, { errors }),
    ).catch((e: unknown) => e);

    expect((error as ApiError).errors).toEqual(errors);
  });
});

describe("postSync", () => {
  it("posts to the action and returns the validation errors", async () => {
    const seen: { url: string; method: string | undefined }[] = [];
    const fetchFn: typeof fetch = (url, init) => {
      seen.push({ url: url as string, method: init?.method });
      return Promise.resolve(Response.json({ errors: [] }));
    };

    expect(await postSync(fetchFn)).toEqual({ errors: [] });
    expect(seen).toEqual([{ url: "/api/sync", method: "POST" }]);
  });

  it("carries the server error of a failed run", async () => {
    const errors = [{ op: null, field: "", code: "sync_failed", message: "x" }];

    const error = await postSync(stubFetch(500, { errors })).catch(
      (e: unknown) => e,
    );

    expect((error as ApiError).errors).toEqual(errors);
  });
});

describe("subscribeRevisions", () => {
  function setup() {
    const source = {
      onmessage: null as ((e: MessageEvent<string>) => void) | null,
      onopen: null as (() => void) | null,
      onerror: null as (() => void) | null,
      closed: false,
      close() {
        source.closed = true;
      },
    };
    const seen: (number | boolean)[] = [];
    const close = subscribeRevisions(
      (r) => seen.push(r),
      (up) => seen.push(up),
      () => source,
    );
    return { source, seen, close };
  }

  it("reports revisions and stops on close", () => {
    const { source, seen, close } = setup();

    source.onmessage?.({ data: '{"revision": 7}' } as MessageEvent<string>);
    close();

    expect(seen).toEqual([7]);
    expect(source.closed).toBe(true);
  });

  it("reports the connection going down and up, and bad messages", () => {
    const { source, seen } = setup();

    source.onerror?.();
    source.onopen?.();
    source.onmessage?.({ data: "garbage" } as MessageEvent<string>);

    expect(seen).toEqual([false, true, false]);
  });
});
