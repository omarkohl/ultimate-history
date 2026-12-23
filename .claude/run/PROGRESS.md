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
- 1.5: `create_note` has an optional `guid` (needed by the inverse of `delete_note`). `upload_id` must end in `.jpg`, `.jpeg` or `.png` (the store names uploads that way in 1.6).
- 1.5: the inverse is built from the diff before/after, with versions of the state it applies to. Pictures are reversible: a media action that deletes or overwrites a file has `keep_as`; the store (1.6) must save that file as upload `keep_as` first, and the inverse `set_picture` uses it as `upload_id`.
- 1.5: after a changeset, only errors of touched notes are reported, so old problems elsewhere do not block it. `duplicate_picture` is a new data rule in `validate_data`.
- 1.5: `validation.validate` split into `validate_data` (no media) and media checks; `pydantic` added as dependency.
- 1.6: `Store.write` raises `FilesInvalidError` when data files do not load (API maps it to 409 `files_invalid`); changeset errors, including `version_conflict` and `unknown_upload`, are returned as `Errors`.
- 1.6: `refresh` watches the six data files only (not media). Writes first call `refresh`. A write moves the upload into `src/media`; `keep_as` files stay in `.cache/uploads/`.
- 1.6: media writes are staged (copies and temp files), CSVs are replaced, then old files are removed; a failure cleans the temp files. Renames go through temp names (swaps are safe) and a rename onto an unrelated existing file is refused (`media_conflict`). Upload limit: 10 MB.
- 1.7: `index` sits below `store` in the layer table (the store builds it), unlike the order in design §4. Every statement except SELECT (reads, functions, recursion) is denied, so all PRAGMAs are refused.
- 1.7: a query that returns more than 10000 rows is an error ("add LIMIT"), values are capped at 10 MB (`setlimit`), `fts3_tokenizer` and `load_extension` are refused by name.

## For review

- 1.6: `typings/brain_brew/` holds a local type stub (`generate_anki_guid() -> str`, as in brain-brew) with `mypy_path = "typings"`, so mypy strict can check `uh/app.py`.

- 1.5: store contract for 1.6: `MediaAction.keep_as` (see Decisions) is needed for undo of picture changes.

- 1.3: TID251 ban on `csv.writer` is deferred to 1.11, so until then nothing enforces `uh.codec.encode` as the only CSV writer.

## Questions

- 1.6: test that `dry_run` writes nothing (files, media, uploads).

- 1.5: applying an inverse runs validation of touched notes, so undoing a fix of an invalid note is refused. Decide for 3.2 (undo) whether the API needs an unchecked mode.

## Blocked
