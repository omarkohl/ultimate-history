import { useId, useMemo, useState } from "react";
import { PHONE, TOUCH, useMedia } from "./hooks";
import { moved, optionId, Options } from "./Options";
import type { NoteFilter } from "./lib/filter";
import type { NamedPeriod } from "./lib/periods";
import { suggest } from "./lib/suggest";
import type { TagGroup } from "./lib/tags";

const SUGGESTIONS = 8;
/** Leaves room for the notes above the keyboard of the phone. */
const PHONE_SUGGESTIONS = 3;

interface Props {
  filter: NoteFilter;
  tags: TagGroup[];
  periods: NamedPeriod[];
  /** Number of notes the filter shows; with none, Enter takes the first suggestion. */
  shown: number;
  onChange: (filter: NoteFilter) => void;
}

export function SearchBox({ filter, tags, periods, shown, onChange }: Props) {
  const list = useId();
  const phone = useMedia(PHONE);
  const touch = useMedia(TOUCH);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const options = useMemo(
    () =>
      suggest(filter.text, filter, tags, periods).slice(
        0,
        phone ? PHONE_SUGGESTIONS : SUGGESTIONS,
      ),
    [phone, tags, periods, filter],
  );
  const expanded = open && options.length > 0;
  const current = active === -1 && shown === 0 ? 0 : active;
  const take = (index: number) => {
    const option = options[index];
    if (option) {
      onChange(option.apply(filter));
      setActive(-1);
    }
  };

  return (
    <div className="search-box">
      <input
        type="text"
        role="combobox"
        data-filter
        aria-label="Search and filter"
        aria-expanded={expanded}
        aria-controls={list}
        aria-activedescendant={
          expanded && current >= 0 ? optionId(list, current) : undefined
        }
        placeholder={
          phone
            ? "Name, tag, period or years"
            : "Name, tag, period or years: 1789-1815 (/)"
        }
        enterKeyHint="search"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        value={filter.text}
        onChange={(e) => {
          setOpen(true);
          setActive(-1);
          onChange({ ...filter, text: e.target.value });
        }}
        onFocus={() => {
          setOpen(true);
        }}
        onBlur={() => {
          setOpen(false);
        }}
        onKeyDown={(e) => {
          const next = moved(e.key, active, options.length);
          if (expanded && next !== null) {
            e.preventDefault();
            setActive(next);
          } else if (expanded && e.key === "Enter" && current >= 0) {
            e.preventDefault();
            take(current);
          } else if (touch && e.key === "Enter") {
            e.currentTarget.blur();
          } else if (expanded && e.key === "Escape") {
            e.stopPropagation();
            setOpen(false);
          } else if (e.key === "Backspace" && filter.text === "") {
            onChange({ ...filter, tags: filter.tags.slice(0, -1) });
          }
        }}
      />
      {filter.text !== "" && (
        <button
          type="button"
          className="clear"
          aria-label="Clear the search text"
          onClick={() => {
            onChange({ ...filter, text: "" });
          }}
        >
          ✕
        </button>
      )}
      {expanded && (
        <div className="popup">
          <p className="popup-hint">
            Filter by this instead{touch ? "" : " (↓ Enter)"}
          </p>
          <Options
            id={list}
            label="Matching filters"
            options={options}
            chosen={[]}
            active={current}
            headings={false}
            onPick={take}
          />
        </div>
      )}
    </div>
  );
}
