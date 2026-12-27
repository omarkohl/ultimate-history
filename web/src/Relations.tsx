import {
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Errors } from "./Errors";
import { RelationList, RelationsTitle } from "./RelationList";
import { useClickOutside } from "./hooks";
import type { Note, NoteType, Relation } from "./lib/api";
import { noteHash } from "./lib/route";
import {
  addNotice,
  MAX_IMPORTANT,
  canHaveReverse,
  choiceProblem,
  isAbout,
  relationGroups,
  reverseOf,
  targetChoices,
  targetOptions,
  withOutcome,
  type ErrorsByKey,
  type RelationGroup,
} from "./lib/relations";
import type { createEditActions } from "./lib/edit-actions";
import type { ApplyOutcome } from "./lib/store";
import { plainText, titleOf } from "./lib/text";
import { Way } from "./Way";
import { OldMark, type Translating } from "./FieldPair";
import { inLanguage, type Translated } from "./lib/content";
import { messages } from "./lib/messages";
import { placeKey } from "./lib/translations";

type Actions = ReturnType<typeof createEditActions>;

interface Props {
  note: Note;
  notes: Note[];
  relations: Relation[];
  byGuid: Map<string, Note>;
  actions: Actions;
  translating: Translating | null;
  onNewCard: (type: NoteType) => void;
}

export function Relations({
  note,
  notes,
  relations,
  byGuid,
  actions,
  translating,
  onNewCard,
}: Props) {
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
  const here = plainText(titleOf(note));
  const describe = (r: Relation, key: string) => {
    const outgoing = r.source_guid === note.guid;
    return (
      <Description
        here={here}
        other={plainText(outgoing ? r.target_title : r.source_title)}
        direction={outgoing ? "to" : "from"}
        value={r.description}
        onSave={async (text) =>
          (
            await report(
              key,
              actions.setRelation(r.source_guid, r.target_guid, text, {}),
            )
          ).ok
        }
        translation={
          translating && r.description !== ""
            ? {
                language: translating.language,
                value: r.translations[translating.language] ?? "",
                isOld: translating.old.has(
                  placeKey(r.source_guid, "relation", r.target_guid),
                ),
                onSave: async (text) =>
                  (
                    await report(
                      key,
                      actions.translateRelation(
                        r.source_guid,
                        r.target_guid,
                        translating.language,
                        text,
                      ),
                    )
                  ).ok,
                onKeep: () =>
                  void report(
                    key,
                    actions.keepRelationTranslation(
                      r.source_guid,
                      r.target_guid,
                      translating.language,
                    ),
                  ),
              }
            : null
        }
      />
    );
  };
  const missingReverse = (r: Relation, key: string) => {
    const outgoing = r.source_guid === note.guid;
    const other = outgoing ? r.target_guid : r.source_guid;
    if (
      !canHaveReverse(byGuid.get(r.source_guid)?.type ?? "qa") ||
      reverseOf(relations, r.source_guid, r.target_guid)
    ) {
      return null;
    }
    return (
      <MissingReverse
        here={here}
        title={plainText(outgoing ? r.target_title : r.source_title)}
        direction={outgoing ? "from" : "to"}
        oneWay={r.one_way}
        onCreate={async (description) => {
          keepFocus.current = other;
          return (
            await report(
              key,
              actions.setRelation(
                r.target_guid,
                r.source_guid,
                description,
                {},
              ),
            )
          ).ok;
        }}
        onOneWay={(oneWay) => {
          keepFocus.current = other;
          void report(
            key,
            actions.markOneWay(r.source_guid, r.target_guid, oneWay),
          );
        }}
      />
    );
  };
  const row = (r: Relation) => {
    const back = reverseOf(relations, note.guid, r.target_guid);
    return (
      <RelationRow
        key={r.target_guid}
        relation={r}
        errors={messagesOf(`row:${r.target_guid}`)}
        hasBack={back !== undefined}
        descriptions={
          <>
            {describe(r, `row:${r.target_guid}`)}
            {back && describe(back, `row:${r.target_guid}`)}
          </>
        }
        reverse={missingReverse(r, `row:${r.target_guid}`)}
        onToggle={() => {
          keepFocus.current = r.target_guid;
          void report(
            `row:${r.target_guid}`,
            actions.toggleAnki(r.source_guid, r.target_guid),
          );
        }}
        onRemove={() => {
          keepFocus.current = null;
          void report(
            `row:${r.target_guid}`,
            actions.removeRelation(r.source_guid, r.target_guid),
          ).then(() => addInput.current?.focus());
        }}
      />
    );
  };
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

  const cards = groups.incoming.filter(isAbout);
  const others = groups.incoming.filter((g) => !isAbout(g));
  const incoming = (g: RelationGroup) => (
    <RelationList key={g.type} group={g} incoming>
      {g.relations.map((r) => (
        <li key={r.source_guid}>
          <span className="lead" />
          <div>
            <a href={noteHash(r.source_id)}>{plainText(r.source_title)}</a>
            {describe(r, `reverse:${r.source_guid}`)}
          </div>
          {missingReverse(r, `reverse:${r.source_guid}`)}
          <Errors messages={messagesOf(`reverse:${r.source_guid}`)} />
        </li>
      ))}
    </RelationList>
  );

  return (
    <section aria-label={messages().relations} className="relations">
      <RelationsTitle />
      <Errors messages={withoutRow} />
      {groups.outgoing.map((g) => (
        <RelationList
          key={g.type}
          group={g}
          note={`★ ${messages().filter.of(g.important, MAX_IMPORTANT)}`}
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
      {cards.map(incoming)}
      {canHaveReverse(note.type) && (
        <p className="new-card">
          {messages().relation.newQuestion}
          <button
            type="button"
            onClick={() => {
              onNewCard("qa");
            }}
          >
            + {messages().types.qa}
          </button>
          <button
            type="button"
            onClick={() => {
              onNewCard("cloze");
            }}
          >
            + {messages().types.cloze}
          </button>
        </p>
      )}
      {others.length > 0 && <h3>{messages().oneWayHeading}</h3>}
      {others.map(incoming)}
    </section>
  );
}

interface MissingReverseProps {
  here: string;
  title: string;
  direction: "to" | "from";
  oneWay: boolean;
  onCreate: (description: string) => Promise<boolean>;
  onOneWay: (oneWay: boolean) => void;
}

/** A chip is a state, a button is an action. */
function MissingReverse({
  here,
  title,
  direction,
  oneWay,
  onCreate,
  onOneWay,
}: MissingReverseProps) {
  const m = messages().relation;
  const [open, setOpen] = useState(false);
  if (oneWay) {
    return (
      <span className="chip" title={m.oneWayTitle}>
        {m.oneWay}
        <button
          type="button"
          className="removes"
          aria-label={m.removeOneWay(title)}
          title={m.removeMark}
          onClick={() => {
            onOneWay(false);
          }}
        >
          ✕
        </button>
      </span>
    );
  }
  if (open) {
    return (
      <div className="reverse-draft">
        <Way here={here} other={title} direction={direction}>
          <DescriptionInput
            label={m.reverseLabel[direction](title)}
            placeholder={m.reverse}
            initial=""
            onSave={onCreate}
            onClose={() => {
              setOpen(false);
            }}
          />
        </Way>
      </div>
    );
  }
  return (
    <span className="row-actions">
      <button
        type="button"
        aria-label={m.createLabel[direction](title)}
        title={m.createTitle[direction]}
        onClick={() => {
          setOpen(true);
        }}
      >
        {m.createReverse}
      </button>
      <button
        type="button"
        aria-label={m.keepLabel(title)}
        title={m.keepTitle}
        onClick={() => {
          onOneWay(true);
        }}
      >
        {m.keepOneWay}
      </button>
    </span>
  );
}

interface DescriptionInputProps {
  label: string;
  placeholder?: string;
  initial: string;
  onSave: (description: string) => Promise<boolean>;
  onClose: () => void;
}

/** `Enter` always saves; a click outside saves only a changed text. */
function DescriptionInput({
  label,
  placeholder,
  initial,
  onSave,
  onClose,
}: DescriptionInputProps) {
  const [draft, setDraft] = useState(initial);
  const input = useRef<HTMLInputElement>(null);
  const save = async () => {
    if (await onSave(draft.trim())) {
      onClose();
    }
  };
  useClickOutside(input, true, () => {
    if (draft.trim() === initial) {
      onClose();
    } else {
      void save();
    }
  });
  return (
    <input
      ref={input}
      autoFocus
      aria-label={label}
      placeholder={placeholder}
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
          onClose();
        }
      }}
    />
  );
}

interface DescriptionProps {
  here: string;
  other: string;
  direction: "to" | "from";
  value: string;
  onSave: (description: string) => Promise<boolean>;
  translation: {
    language: Translated;
    value: string;
    isOld: boolean;
    onSave: (description: string) => Promise<boolean>;
    onKeep: () => void;
  } | null;
}

function Description({
  here,
  other,
  direction,
  value,
  onSave,
  translation,
}: DescriptionProps) {
  const m = messages();
  const label = m.relation.descriptionOf[direction](other);
  const edit = m.relation.editDescription[direction](other);
  return (
    <>
      <Way here={here} other={other} direction={direction}>
        <DescriptionText
          label={label}
          edit={edit}
          value={value}
          empty={m.noDescription}
          onSave={onSave}
        />
      </Way>
      {translation && (
        <div className="translation" lang={translation.language}>
          <DescriptionText
            label={inLanguage(label, translation.language)}
            edit={inLanguage(edit, translation.language)}
            value={translation.value}
            empty={`(${m.translation.missing})`}
            onSave={translation.onSave}
          />
          {translation.isOld && translation.value !== "" && (
            <OldMark onKeep={translation.onKeep} />
          )}
        </div>
      )}
    </>
  );
}

interface TextProps {
  label: string;
  edit: string;
  value: string;
  empty: string;
  onSave: (description: string) => Promise<boolean>;
}

function DescriptionText({ label, edit, value, empty, onSave }: TextProps) {
  const [editing, setEditing] = useState(false);
  return editing ? (
    <DescriptionInput
      label={label}
      initial={value}
      onSave={async (text) => text === value || (await onSave(text))}
      onClose={() => {
        setEditing(false);
      }}
    />
  ) : (
    <button
      type="button"
      className="field-value inline"
      data-edit="description"
      aria-label={edit}
      onClick={() => {
        setEditing(true);
      }}
    >
      {value || empty}
    </button>
  );
}

interface RowProps {
  relation: Relation;
  errors: string[];
  hasBack: boolean;
  descriptions: ReactNode;
  reverse: ReactNode;
  onToggle: () => void;
  onRemove: () => void;
}

function RelationRow({
  relation,
  errors,
  hasBack,
  descriptions,
  reverse,
  onToggle,
  onRemove,
}: RowProps) {
  const m = messages().relation;
  const title = plainText(relation.target_title);
  return (
    <li data-relation={relation.target_guid}>
      <button
        type="button"
        aria-pressed={relation.important}
        className="star-button"
        aria-label={m.important(title)}
        title={m.importantTitle}
        onClick={onToggle}
      >
        {relation.important ? "★" : "☆"}
      </button>
      <div>
        <a href={noteHash(relation.target_id)}>{title}</a>
        {descriptions}
      </div>
      {reverse}
      <button
        type="button"
        className="quiet removes"
        title={hasBack ? m.removeOnly : m.remove}
        aria-label={m.removeLabel(title)}
        onClick={onRemove}
      >
        <TrashIcon />
      </button>
      <Errors messages={errors} />
    </li>
  );
}

function TrashIcon() {
  return (
    <svg className="icon" viewBox="0 0 16 16" aria-hidden="true">
      <path d="M2.5 4.5h11M6 4.5V2.5h4v2M4 4.5l.6 9h6.8l.6-9M6.7 7v4M9.3 7v4" />
    </svg>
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
  const m = messages().relation;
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
      aria-label={m.add}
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
      <label htmlFor={`${id}-target`}>{m.addTo}</label>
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
      <label htmlFor={`${id}-description`}>{messages().description}</label>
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
          {m.alsoReverse}
        </label>
      )}
      {reverse && canHaveReverse(note.type) && (
        <>
          <label htmlFor={`${id}-reverse`}>{m.reverse}</label>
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
      <button type="submit">{m.add}</button>
      <Errors messages={errors} />
    </form>
  );
}
