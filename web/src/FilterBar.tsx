import { useMemo, useState, type ReactNode } from "react";
import { FilterStatus } from "./FilterStatus";
import { PHONE, useMedia } from "./hooks";
import { Menu } from "./Menu";
import { SearchBox } from "./SearchBox";
import { TagChooser } from "./TagChooser";
import { TimeChooser } from "./TimeChooser";
import type { Note } from "./lib/api";
import {
  countTypes,
  filterNotes,
  isFiltered,
  NO_FILTER,
  NOTE_TYPES,
  toggled,
  type FilterContext,
  type NoteFilter,
} from "./lib/filter";
import { countGaps, TRANSLATION_GAPS, type GapKind } from "./lib/gaps";
import type { NamedPeriod } from "./lib/periods";
import { tagGroups, type TagNames } from "./lib/tags";
import { messages } from "./lib/messages";

const GAP_KINDS: GapKind[] = ["no-relations", "missing-reverse", "free-slots"];

interface Props {
  notes: Note[];
  context: FilterContext;
  periods: NamedPeriod[];
  filter: NoteFilter;
  shown: number;
  curating: boolean;
  tagNames: TagNames;
  /** The person reads or edits another language than English. */
  translated: boolean;
  /** Hidden, not removed: it keeps what is open. */
  hidden: boolean;
  onChange: (filter: NoteFilter) => void;
  /** What stands at the end of the row, always visible. */
  children?: ReactNode;
}

/** The same bar above the list and the timeline, so a filter looks and works the same. */
export function FilterBar({
  notes,
  context,
  periods,
  filter,
  shown,
  curating,
  tagNames,
  translated,
  hidden,
  onChange,
  children,
}: Props) {
  const m = messages();
  const phone = useMedia(PHONE);
  const [open, setOpen] = useState(false);
  const all = useMemo(
    () => countTypes(notes, NO_FILTER, context),
    [notes, context],
  );
  const matching = useMemo(
    () => countTypes(notes, filter, context),
    [notes, filter, context],
  );
  const { types, period, gap } = filter;
  const tags = useMemo(
    () =>
      tagGroups(
        filterNotes(notes, { ...NO_FILTER, types, period, gap }, context),
        tagNames,
      ),
    [notes, types, period, gap, context, tagNames],
  );
  const gaps = useMemo(() => countGaps(context.gaps), [context]);
  const filtered = isFiltered(filter);
  const chosen =
    types.length + filter.tags.length + (period ? 1 : 0) + (gap ? 1 : 0);

  return (
    <search className="filter-bar" aria-label={m.filter.title} hidden={hidden}>
      <div className="filter-row">
        <SearchBox
          filter={filter}
          tags={tags}
          periods={periods}
          shown={shown}
          onChange={onChange}
        />
        {phone && (
          <button
            type="button"
            aria-expanded={open}
            onClick={() => {
              setOpen(!open);
            }}
          >
            {m.filter.title}{" "}
            {chosen > 0 && <span className="count">{chosen}</span>}{" "}
            {open ? "▴" : "▾"}
          </button>
        )}
        {phone && children}
        {(!phone || open) && (
          <>
            <div
              role="group"
              aria-label={m.filter.noteTypes}
              className="type-buttons"
            >
              {NOTE_TYPES.map((t, i) => (
                <button
                  key={t}
                  type="button"
                  aria-pressed={types.includes(t)}
                  title={m.filter.onlyType(m.types[t], i + 1)}
                  onClick={() => {
                    onChange({ ...filter, types: toggled(types, t) });
                  }}
                >
                  {phone ? "" : `${String(i + 1)} `}
                  {m.types[t]} (
                  {filtered && matching[t] !== all[t]
                    ? m.filter.of(matching[t], all[t])
                    : all[t]}
                  )
                </button>
              ))}
            </div>
            <Menu
              label={m.filter.time}
              title={m.filter.timeTitle}
              chosen={period ? 1 : 0}
            >
              {(close) => (
                <TimeChooser
                  period={period}
                  periods={periods}
                  count={(p) =>
                    filterNotes(notes, { ...filter, period: p }, context).length
                  }
                  onChange={(next) => {
                    onChange({ ...filter, period: next });
                  }}
                  onDone={close}
                />
              )}
            </Menu>
            <Menu
              label={m.tags}
              title={m.filter.tagsTitle}
              chosen={filter.tags.length}
            >
              {() => (
                <TagChooser
                  groups={tags}
                  chosen={filter.tags}
                  onToggle={(tag) => {
                    onChange({ ...filter, tags: toggled(filter.tags, tag) });
                  }}
                />
              )}
            </Menu>
            {curating && (
              <Menu
                label={m.filter.todo}
                title={m.filter.todoTitle}
                chosen={gap ? 1 : 0}
              >
                {(close) => (
                  <ul className="gap-options">
                    {[
                      ...GAP_KINDS,
                      ...(gaps["missing-english"] > 0 ||
                      gap === "missing-english"
                        ? (["missing-english"] as const)
                        : []),
                      ...(translated ? TRANSLATION_GAPS : []),
                    ].map((kind) => (
                      <li key={kind}>
                        <button
                          type="button"
                          aria-pressed={gap === kind}
                          onClick={() => {
                            onChange({
                              ...filter,
                              gap: gap === kind ? null : kind,
                            });
                            close();
                          }}
                        >
                          {m.gaps[kind]}{" "}
                          <span className="count">{gaps[kind]}</span>
                        </button>
                        <p className="popup-hint">{m.gapHints[kind]}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </Menu>
            )}
          </>
        )}
        {!phone && children}
      </div>
      {filtered && (
        <FilterStatus
          filter={filter}
          shown={shown}
          total={notes.length}
          tagNames={tagNames}
          onChange={onChange}
        />
      )}
    </search>
  );
}
