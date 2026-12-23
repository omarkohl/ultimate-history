import { useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Errors } from "./Errors";
import { RelationList } from "./RelationList";
import { useClickOutside } from "./hooks";
import type { Note, Relation } from "./lib/api";
import { noteHash } from "./lib/route";
import {
  addNotice,
  MAX_IMPORTANT,
  canHaveReverse,
  choiceProblem,
  relationGroups,
  reverseOf,
  targetChoices,
  targetOptions,
  withOutcome,
  type ErrorsByKey,
} from "./lib/relations";
import type { createEditActions } from "./lib/edit-actions";
import type { ApplyOutcome } from "./lib/store";
import { plainText } from "./lib/text";

type Actions = ReturnType<typeof createEditActions>;

interface Props {
  note: Note;
  notes: Note[];
  relations: Relation[];
  byGuid: Map<string, Note>;
  actions: Actions;
}

export function Relations({ note, notes, relations, byGuid, actions }: Props) {
  const [errors, setErrors] = useState<ErrorsByKey>({});
  const addInput = useRef<HTMLInputElement>(null);
  const keepFocus = useRef<string | null>(null);
  const groups = relationGroups(relations, byGuid, note.guid);

  useLayoutEffect(() => {
    if (
      keepFocus.current !== null &&
      document.activeElement === document.body
    ) {
      document
        .querySelector<HTMLElement>(
          `[data-relation="${CSS.escape(keepFocus.current)}"] button[aria-pressed]`,
        )
        ?.focus();
    }
  });

  const report = async (key: string, pending: Promise<ApplyOutcome>) => {
    setErrors((prev) => ({ ...prev, [key]: [] }));
    const outcome = await pending;
    setErrors((prev) => withOutcome(prev, key, outcome));
    return outcome;
  };

  const messagesOf = (key: string) => (errors[key] ?? []).map((e) => e.message);
  const row = (r: Relation) => (
    <RelationRow
      key={r.target_guid}
      relation={r}
      errors={messagesOf(`row:${r.target_guid}`)}
      onToggle={() => {
        keepFocus.current = r.target_guid;
        void report(
          `row:${r.target_guid}`,
          actions.toggleAnki(r.source_guid, r.target_guid),
        );
      }}
      onDescription={async (description) =>
        (
          await report(
            `row:${r.target_guid}`,
            actions.setRelation(r.source_guid, r.target_guid, description, {}),
          )
        ).ok
      }
      onRemove={() => {
        keepFocus.current = null;
        void report(
          `row:${r.target_guid}`,
          actions.removeRelation(r.source_guid, r.target_guid),
        ).then(() => addInput.current?.focus());
      }}
    />
  );
  const placed = new Set([
    "add",
    ...groups.outgoing.flatMap((g) =>
      g.relations.map((r) => `row:${r.target_guid}`),
    ),
    ...groups.incoming.flatMap((g) =>
      g.relations.map((r) => `reverse:${r.source_guid}`),
    ),
  ]);
  const withoutRow = Object.keys(errors)
    .filter((key) => !placed.has(key))
    .flatMap(messagesOf);

  return (
    <section aria-label="Relations" className="relations">
      <h3>Relations</h3>
      <Errors messages={withoutRow} />
      {groups.outgoing.map((g) => (
        <RelationList
          key={g.type}
          group={g}
          note={`★ ${String(g.important)} of ${String(MAX_IMPORTANT)}`}
        >
          {g.relations.map(row)}
        </RelationList>
      ))}
      {groups.hint !== null && <p className="hint">{groups.hint}</p>}
      <AddRelation
        note={note}
        notes={notes}
        relations={relations}
        inputRef={addInput}
        errors={messagesOf("add")}
        onAdd={(target, description, reverse) =>
          report(
            "add",
            actions.setRelation(note.guid, target, description, {
              ...(reverse === null ? {} : { reverse }),
            }),
          )
        }
      />
      {groups.incoming.length > 0 && <h3>From other notes to this one</h3>}
      {groups.incoming.map((g) => (
        <RelationList key={g.type} group={g} incoming>
          {g.relations.map((r) => (
            <li key={r.source_guid}>
              <span className="lead" aria-hidden="true">
                ←
              </span>
              <div>
                <a href={noteHash(r.source_id)}>{plainText(r.source_title)}</a>
                <p>{r.description || "(no description)"}</p>
              </div>
              {canHaveReverse(byGuid.get(r.source_guid)?.type ?? "qa") &&
                !reverseOf(relations, r.source_guid, note.guid) && (
                  <MissingReverse
                    title={plainText(r.source_title)}
                    oneWay={r.one_way}
                    onCreate={() => {
                      void report(
                        `reverse:${r.source_guid}`,
                        actions.setRelation(note.guid, r.source_guid, "", {}),
                      );
                    }}
                    onOneWay={(oneWay) => {
                      void report(
                        `reverse:${r.source_guid}`,
                        actions.markOneWay(r.source_guid, note.guid, oneWay),
                      );
                    }}
                  />
                )}
              <Errors messages={messagesOf(`reverse:${r.source_guid}`)} />
            </li>
          ))}
        </RelationList>
      ))}
    </section>
  );
}

interface MissingReverseProps {
  title: string;
  oneWay: boolean;
  onCreate: () => void;
  onOneWay: (oneWay: boolean) => void;
}

/** A chip is a state, a button is an action. */
function MissingReverse({
  title,
  oneWay,
  onCreate,
  onOneWay,
}: MissingReverseProps) {
  if (oneWay) {
    return (
      <span className="chip" title="One-way on purpose: no reverse is needed">
        One-way
        <button
          type="button"
          aria-label={`Remove the one-way mark: ${title}`}
          title="Remove this mark"
          onClick={() => {
            onOneWay(false);
          }}
        >
          ✕
        </button>
      </span>
    );
  }
  return (
    <span className="row-actions">
      <button
        type="button"
        aria-label={`Create reverse to ${title}`}
        title="Add the relation from this note back to that one"
        onClick={onCreate}
      >
        Create reverse
      </button>
      <button
        type="button"
        aria-label={`Keep one-way: ${title}`}
        title="No reverse relation is needed; do not list it as missing"
        onClick={() => {
          onOneWay(true);
        }}
      >
        Keep one-way
      </button>
    </span>
  );
}

interface RowProps {
  relation: Relation;
  errors: string[];
  onToggle: () => void;
  onDescription: (description: string) => Promise<boolean>;
  onRemove: () => void;
}

function RelationRow({
  relation,
  errors,
  onToggle,
  onDescription,
  onRemove,
}: RowProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const title = plainText(relation.target_title);
  const save = async () => {
    if (draft === null) {
      return;
    }
    if (
      draft.trim() === relation.description ||
      (await onDescription(draft.trim()))
    ) {
      setDraft(null);
    }
  };
  useClickOutside(input, draft !== null, () => void save());
  return (
    <li data-relation={relation.target_guid}>
      <button
        type="button"
        aria-pressed={relation.important}
        aria-label={`Important: ${title}`}
        title="Important relations are on the Anki card (at most 5 persons and 5 events)"
        onClick={onToggle}
      >
        {relation.important ? "★" : "☆"}
      </button>
      <div>
        <a href={noteHash(relation.target_id)}>{title}</a>
        {draft === null ? (
          <button
            type="button"
            className="field-value inline"
            data-edit="description"
            aria-label={`Edit description for ${title}`}
            onClick={() => {
              setDraft(relation.description);
            }}
          >
            {relation.description || "(no description)"}
          </button>
        ) : (
          <input
            ref={input}
            autoFocus
            aria-label={`Description for ${title}`}
            value={draft}
            onChange={(e) => {
              setDraft(e.target.value);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                void save();
              } else if (e.key === "Escape") {
                e.preventDefault();
                e.stopPropagation();
                setDraft(null);
              }
            }}
          />
        )}
      </div>
      <button
        type="button"
        className="quiet"
        title="Remove this relation"
        aria-label={`Remove relation to ${title}`}
        onClick={onRemove}
      >
        ✕
      </button>
      <Errors messages={errors} />
    </li>
  );
}

interface AddProps {
  note: Note;
  notes: Note[];
  relations: Relation[];
  inputRef: React.RefObject<HTMLInputElement | null>;
  errors: string[];
  onAdd: (
    target: string,
    description: string,
    reverse: string | null,
  ) => Promise<ApplyOutcome>;
}

function AddRelation({
  note,
  notes,
  relations,
  inputRef,
  errors,
  onAdd,
}: AddProps) {
  const id = useId();
  const [target, setTarget] = useState("");
  const [description, setDescription] = useState("");
  const [reverse, setReverse] = useState(false);
  const [reverseText, setReverseText] = useState("");
  const [problem, setProblem] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const choices = useMemo(
    () =>
      targetChoices(
        targetOptions(
          notes,
          note.guid,
          relations.filter((r) => r.source_guid === note.guid),
        ),
      ),
    [notes, note.guid, relations],
  );
  const chosen = choices.find((c) => c.label === target.trim())?.note;

  const choose = (value: string) => {
    setTarget(value);
    setProblem("");
    const match = choices.find((c) => c.label === value.trim())?.note;
    const back = match && reverseOf(relations, note.guid, match.guid);
    setReverseText(back ? back.description : "");
  };

  const submit = async () => {
    if (!chosen) {
      setProblem(
        choiceProblem(
          target,
          notes,
          note.guid,
          relations.filter((r) => r.source_guid === note.guid),
        ),
      );
      inputRef.current?.focus();
      return;
    }
    setNotice(null);
    const outcome = await onAdd(
      chosen.guid,
      description.trim(),
      reverse && canHaveReverse(note.type) ? reverseText.trim() : null,
    );
    if (outcome.ok) {
      setNotice(addNotice(outcome.result.relations, chosen.guid));
      setTarget("");
      setDescription("");
      setReverse(false);
      setReverseText("");
      inputRef.current?.focus();
    }
  };

  return (
    <form
      aria-label="Add relation"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          e.currentTarget.querySelector("input")?.blur();
        }
      }}
    >
      <label htmlFor={`${id}-target`}>Add relation to</label>
      <input
        id={`${id}-target`}
        ref={inputRef}
        data-add-relation
        list={`${id}-options`}
        value={target}
        aria-invalid={problem !== ""}
        aria-describedby={problem === "" ? undefined : `${id}-problem`}
        onChange={(e) => {
          choose(e.target.value);
        }}
      />
      <Errors id={`${id}-problem`} messages={problem === "" ? [] : [problem]} />
      <datalist id={`${id}-options`}>
        {choices.map((c) => (
          <option key={c.note.guid} value={c.label} />
        ))}
      </datalist>
      <label htmlFor={`${id}-description`}>Description</label>
      <input
        id={`${id}-description`}
        value={description}
        onChange={(e) => {
          setDescription(e.target.value);
        }}
      />
      {canHaveReverse(note.type) && (
        <label>
          <input
            type="checkbox"
            checked={reverse}
            onChange={(e) => {
              setReverse(e.target.checked);
            }}
          />{" "}
          Also add reverse
        </label>
      )}
      {reverse && canHaveReverse(note.type) && (
        <>
          <label htmlFor={`${id}-reverse`}>Reverse description</label>
          <input
            id={`${id}-reverse`}
            value={reverseText}
            onChange={(e) => {
              setReverseText(e.target.value);
            }}
          />
        </>
      )}
      {notice !== null && <p role="status">{notice}</p>}
      <button type="submit">Add relation</button>
      <Errors messages={errors} />
    </form>
  );
}
