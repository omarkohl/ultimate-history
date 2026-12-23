# Progress

## Decisions

- 1.3: the TID251 `banned-api` rule moved to 1.11 (legacy CSV writers exist until then; no per-file ignore).
- 1.3: `version` is a method of `Dataset`, not `Note`: the hash needs the outgoing relations.
- 1.3: `decode` requires all six files (incl. `relation_extra.csv`, added header-only) and returns `LoadErrors` with `{file, row, column, code, message}`.
- 1.3: architecture test layer table lists only existing modules; later steps add theirs.

## For review

- 1.3: TID251 ban on `csv.writer` is deferred to 1.11, so until then nothing enforces `uh.codec.encode` as the only CSV writer.

## Questions

## Blocked
