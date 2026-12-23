# Progress

## Decisions

- 1.3: the TID251 `banned-api` rule moved to 1.11 (legacy CSV writers exist until then; no per-file ignore).
- 1.3: `version` is a method of `Dataset`, not `Note`: the hash needs the outgoing relations.
- 1.3: `decode` requires all six files (incl. `relation_extra.csv`, added header-only) and returns `LoadErrors` with `{file, row, column, code, message}`.
- 1.3: architecture test layer table lists only existing modules; later steps add theirs.

- 1.4: auto-fix reuses the codec: `decode(files, repair=True)` accepts a date mismatch or a single fuzzy name match (>= 0.8), then `encode` writes canonical form. Image rename skips when the target name exists.
- 1.4: file I/O of `main.py validate` lives in `uh/cli.py` (adapter); option `--repo DIR` exists for tests.
- 1.4: the "free Anki slots" curation report is not in `validate`; it belongs to `/api/validate` (1.8).
- 1.4: `main.py validate` is tested per rule in a parametrized test. `too_many_in_anki`, `unknown_note` and `bad_target_type` cannot occur in files (5 columns, typed columns), so only the domain tests cover them.

## For review

- 1.3: TID251 ban on `csv.writer` is deferred to 1.11, so until then nothing enforces `uh.codec.encode` as the only CSV writer.

## Questions

## Blocked
