import type { ChangesetResult } from "../src/lib/api";

export function result(over: Partial<ChangesetResult> = {}): ChangesetResult {
  return {
    revision: 0,
    dry_run: false,
    created: {},
    relations: [],
    versions: {},
    media: [],
    inverse: { actor: "local", dry_run: false, ops: [] },
    ...over,
  };
}
