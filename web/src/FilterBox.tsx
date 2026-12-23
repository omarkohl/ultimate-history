import { useId, useMemo, useRef, useState } from "react";
import { useClickOutside } from "./hooks";
import type { NoteFilter } from "./lib/list";
import {
  categoryOf,
  findTags,
  toggleTag,
  type TagGroup,
  type TagOption,
} from "./lib/tags";

const SUGGESTIONS = 6;

interface OptionsProps {
  id: string;
  label: string;
  options: TagOption[];
  chosen: string[];
  active: number;
  grouped: boolean;
  onToggle: (tag: string) => void;
}

const optionId = (list: string, i: number) => `${list}-${String(i)}`;

function TagOptions({
  id,
  label,
  options,
  chosen,
  active,
  grouped,
  onToggle,
}: OptionsProps) {
  return (
    <ul role="listbox" id={id} aria-label={label} aria-multiselectable="true">
      {options.map((o, i) => {
        const category = categoryOf(o.tag);
        const previous = options[i - 1];
        const first = !previous || categoryOf(previous.tag) !== category;
        const selected = chosen.includes(o.tag);
        return (
          <li
            key={o.tag}
            id={optionId(id, i)}
            role="option"
            aria-selected={selected}
            className={i === active ? "is-active" : undefined}
            ref={(el) => {
              if (i === active) {
                el?.scrollIntoView({ block: "nearest" });
              }
            }}
            onPointerDown={(e) => {
              e.preventDefault();
            }}
            onClick={() => {
              onToggle(o.tag);
            }}
          >
            {grouped && first && <strong>{category}</strong>}
            <span className="tag-option">
              <span className="check" aria-hidden="true">
                {selected ? "✓" : ""}
              </span>
              <span>
                {!grouped && <small>{category}: </small>}
                {o.label}
              </span>
              <small className="count">{o.count}</small>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/** Arrow keys move `active`; the other keys are left to the caller. */
function moved(key: string, active: number, count: number): number | null {
  return key === "ArrowDown"
    ? Math.min(active + 1, count - 1)
    : key === "ArrowUp"
      ? Math.max(active - 1, -1)
      : null;
}

interface Props<F extends NoteFilter> {
  filter: F;
  groups: TagGroup[];
  /** Number of notes the filter shows; with none, Enter takes the first tag. */
  shown: number;
  onChange: (filter: F) => void;
}

export function FilterBox<F extends NoteFilter>(props: Props<F>) {
  return (
    <div className="filter-box">
      <SearchBox {...props} />
      <TagMenu {...props} />
    </div>
  );
}

function SearchBox<F extends NoteFilter>({
  filter,
  groups,
  shown,
  onChange,
}: Props<F>) {
  const list = useId();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const text = filter.text.trim();
  const options = useMemo(
    () =>
      text === ""
        ? []
        : findTags(groups, text)
            .filter((t) => !filter.tags.includes(t.tag))
            .slice(0, SUGGESTIONS),
    [groups, text, filter.tags],
  );
  const expanded = open && options.length > 0;
  const current = active === -1 && shown === 0 ? 0 : active;
  const take = (tag: string) => {
    onChange({ ...filter, text: "", tags: toggleTag(filter.tags, tag) });
    setActive(-1);
  };

  return (
    <div className="search-box">
      <input
        type="text"
        role="combobox"
        data-filter
        aria-label="Search names and tags"
        aria-expanded={expanded}
        aria-controls={list}
        aria-activedescendant={
          expanded && current >= 0 ? optionId(list, current) : undefined
        }
        placeholder="Names, tags (/)"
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
          const option = options[current];
          if (expanded && next !== null) {
            e.preventDefault();
            setActive(next);
          } else if (expanded && e.key === "Enter" && option) {
            e.preventDefault();
            take(option.tag);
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
          <p className="popup-hint">Filter by a tag instead (↓ Enter)</p>
          <TagOptions
            id={list}
            label="Matching tags"
            options={options}
            chosen={filter.tags}
            active={current}
            grouped={false}
            onToggle={take}
          />
        </div>
      )}
    </div>
  );
}

function TagMenu<F extends NoteFilter>({ filter, groups, onChange }: Props<F>) {
  const list = useId();
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(-1);
  const options = useMemo(() => findTags(groups, query), [groups, query]);
  const current = active === -1 && query.trim() !== "" ? 0 : active;
  useClickOutside(box, open, () => {
    setOpen(false);
  });
  const toggle = (tag: string) => {
    onChange({ ...filter, tags: toggleTag(filter.tags, tag) });
  };

  return (
    <div className="tag-menu" ref={box}>
      <button
        ref={button}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => {
          setOpen(!open);
          setQuery("");
          setActive(-1);
        }}
      >
        Tags
        {filter.tags.length > 0 && (
          <span className="count">{filter.tags.length}</span>
        )}{" "}
        ▾
      </button>
      {open && (
        <div
          className="popup"
          role="dialog"
          aria-label="Choose tags"
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.stopPropagation();
              setOpen(false);
              button.current?.focus();
            }
          }}
        >
          <input
            autoFocus
            role="combobox"
            aria-label="Search tags"
            aria-expanded="true"
            aria-controls={list}
            aria-activedescendant={
              current >= 0 ? optionId(list, current) : undefined
            }
            placeholder="Search tags"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(-1);
            }}
            onKeyDown={(e) => {
              const next = moved(e.key, active, options.length);
              const option = options[current];
              if (next !== null) {
                e.preventDefault();
                setActive(next);
              } else if (e.key === "Enter" && option) {
                e.preventDefault();
                toggle(option.tag);
              }
            }}
          />
          {options.length === 0 && (
            <p className="popup-hint">No tag matches.</p>
          )}
          <TagOptions
            id={list}
            label="Tags"
            options={options}
            chosen={filter.tags}
            active={current}
            grouped
            onToggle={toggle}
          />
          <p className="popup-hint">
            Two tags of one group: notes with any of them. Tags of different
            groups: notes with both.
          </p>
        </div>
      )}
    </div>
  );
}
