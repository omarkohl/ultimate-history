import { describe, expect, it } from "vitest";
import { ApiError, getStatus } from "./api";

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
