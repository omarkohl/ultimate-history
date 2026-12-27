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
  TYPE_LABELS,
  type FilterContext,
  type NoteFilter,
} from "./lib/filter";
import { countGaps, GAP_HINTS, GAP_LABELS, type GapKind } from "./lib/gaps";
import type { NamedPeriod } from "./lib/periods";
import { tagGroups } from "./lib/tags";

const GAP_KINDS = Object.keys(GAP_LABELS) as GapKind[];

interface Props {
  notes: Note[];
  context: FilterContext;
  periods: NamedPeriod[];
  filter: NoteFilter;
  shown: number;
  curating: boolean;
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
  hidden,
  onChange,
  children,
}: Props) {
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
      ),
    [notes, types, period, gap, context],
  );
  const gaps = useMemo(() => countGaps(context.gaps), [context]);
  const filtered = isFiltered(filter);
  const chosen =
    types.length + filter.tags.length + (period ? 1 : 0) + (gap ? 1 : 0);

  return (
    <search className="filter-bar" aria-label="Filters" hidden={hidden}>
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
            Filters {chosen > 0 && <span className="count">{chosen}</span>}{" "}
            {open ? "▴" : "▾"}
          </button>
        )}
        {phone && children}
        {(!phone || open) && (
          <>
            <div role="group" aria-label="Note types" className="type-buttons">
              {NOTE_TYPES.map((t, i) => (
                <button
                  key={t}
                  type="button"
                  aria-pressed={types.includes(t)}
                  title={`Show only ${TYPE_LABELS[t]}; several types can be on (${String(i + 1)})`}
                  onClick={() => {
                    onChange({ ...filter, types: toggled(types, t) });
                  }}
                >
                  {phone ? "" : `${String(i + 1)} `}
                  {TYPE_LABELS[t]} (
                  {filtered && matching[t] !== all[t]
                    ? `${String(matching[t])} of ${String(all[t])}`
                    : all[t]}
                  )
                </button>
              ))}
            </div>
            <Menu
              label="Time"
              title="Choose years or a period"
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
            <Menu label="Tags" title="Choose tags" chosen={filter.tags.length}>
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
              <Menu label="To do" title="Choose data gaps" chosen={gap ? 1 : 0}>
                {(close) => (
                  <ul className="gap-options">
                    {GAP_KINDS.map((kind) => (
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
                          {GAP_LABELS[kind]}{" "}
                          <span className="count">{gaps[kind]}</span>
                        </button>
                        <p className="popup-hint">{GAP_HINTS[kind]}</p>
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
          onChange={onChange}
        />
      )}
    </search>
  );
}
