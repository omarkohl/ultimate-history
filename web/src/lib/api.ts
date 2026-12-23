import type { components } from "./api-types";

export type Status = components["schemas"]["StatusOut"];

export class ApiError extends Error {
  constructor(readonly status: number) {
    super(`API request failed with HTTP ${String(status)}`);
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
