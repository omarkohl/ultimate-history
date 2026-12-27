import type { ChangesetOp, Note, Relation, Snapshot } from "./api";

const titleOf = (n: Note) => n.name || n.question || n.text;

const READ_ONLY_KEYS = new Set(["id", "guid", "type", "tags", "version"]);

function withNote(
  snapshot: Snapshot,
  guid: string | null | undefined,
  change: (note: Note) => Note,
): Snapshot {
  const notes = snapshot.notes.map((n) => (n.guid === guid ? change(n) : n));
  const changed = notes.find((n) => n.guid === guid);
  const title = changed ? titleOf(changed) : "";
  return {
    ...snapshot,
    notes,
    relations: snapshot.relations.map((r) => ({
      ...r,
      source_title: r.source_guid === guid ? title : r.source_title,
      target_title: r.target_guid === guid ? title : r.target_title,
    })),
  };
}

function withTexts(
  old: Note["translations"],
  changed: Record<string, Record<string, string>>,
): Note["translations"] {
  const next = { ...old };
  for (const [language, texts] of Object.entries(changed)) {
    const before = old[language] ?? { guid: "", texts: {} };
    next[language] = { ...before, texts: { ...before.texts, ...texts } };
  }
  return next;
}

function setRelation(
  snapshot: Snapshot,
  op: Extract<ChangesetOp, { op: "set_relation" }>,
): Snapshot {
  const source = snapshot.notes.find((n) => n.guid === op.source.guid);
  const target = snapshot.notes.find((n) => n.guid === op.target.guid);
  const old = snapshot.relations.find(
    (r) => r.source_guid === op.source.guid && r.target_guid === op.target.guid,
  );
  const needsServer =
    op.reverse_description != null || (op.important == null && !old);
  if (!source || !target || needsServer) {
    return snapshot;
  }
  const same = (r: Relation) =>
    r.source_guid === source.guid && r.target_guid === target.guid;
  const next: Relation = {
    source_id: source.id,
    source_guid: source.guid,
    source_title: titleOf(source),
    target_id: target.id,
    target_guid: target.guid,
    target_title: titleOf(target),
    description: op.description,
    important: op.important ?? old?.important ?? false,
    one_way: op.one_way ?? old?.one_way ?? false,
    translations: { ...old?.translations, ...op.translations },
  };
  return {
    ...snapshot,
    relations: (old
      ? snapshot.relations.map((r) => (same(r) ? next : r))
      : [...snapshot.relations, next]
    ).map((r) =>
      r.source_guid === target.guid && r.target_guid === source.guid
        ? { ...r, one_way: false }
        : r,
    ),
  };
}

/**
 * Predicts the effect of ops on a snapshot. Ops that cannot be predicted
 * (creation, pictures, references to new notes) are left to the server answer.
 */
export function predict(snapshot: Snapshot, op: ChangesetOp): Snapshot {
  switch (op.op) {
    case "update_note": {
      const fields = Object.entries(op.fields).filter(
        ([key]) => !READ_ONLY_KEYS.has(key),
      );
      const tags = op.tags;
      return withNote(snapshot, op.note.guid, (n) => ({
        ...n,
        ...Object.fromEntries(fields.filter(([key]) => key in n)),
        ...(tags ? { tags } : {}),
        translations: withTexts(n.translations, op.translations ?? {}),
      }));
    }
    case "delete_note": {
      const guid = op.note.guid;
      return {
        ...snapshot,
        notes: snapshot.notes.filter((n) => n.guid !== guid),
        relations: snapshot.relations.filter(
          (r) => r.source_guid !== guid && r.target_guid !== guid,
        ),
      };
    }
    case "set_relation":
      return setRelation(snapshot, op);
    case "delete_relation":
      return {
        ...snapshot,
        relations: snapshot.relations.filter(
          (r) =>
            r.source_guid !== op.source.guid ||
            r.target_guid !== op.target.guid,
        ),
      };
    default:
      return snapshot;
  }
}
