import { useId, useMemo, useState } from "react";
import { Hint } from "./Hint";
import { TOUCH, useMedia } from "./hooks";
import { moved, optionId, Options } from "./Options";
import { categoryOf, findTags, type TagGroup } from "./lib/tags";

interface Props {
  groups: TagGroup[];
  chosen: string[];
  onToggle: (tag: string) => void;
}

export function TagChooser({ groups, chosen, onToggle }: Props) {
  const list = useId();
  const touch = useMedia(TOUCH);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(-1);
  const options = useMemo(
    () =>
      findTags(groups, query).map((t) => ({
        ...t,
        id: t.tag,
        group: categoryOf(t.tag),
      })),
    [groups, query],
  );
  const current = active === -1 && query.trim() !== "" ? 0 : active;
  const pick = (index: number) => {
    const option = options[index];
    if (option) {
      onToggle(option.tag);
    }
  };
  return (
    <>
      <div className="with-hint">
        <input
          autoFocus={!touch}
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
            if (next !== null) {
              e.preventDefault();
              setActive(next);
            } else if (e.key === "Enter") {
              e.preventDefault();
              pick(current);
            }
          }}
        />
        <Hint label="About the choice of tags">
          <p>Two tags of one group: notes with any of them.</p>
          <p>Tags of different groups: notes with both.</p>
        </Hint>
      </div>
      {options.length === 0 && <p className="popup-hint">No tag matches.</p>}
      <Options
        id={list}
        label="Tags"
        options={options}
        chosen={chosen}
        active={current}
        headings
        onPick={pick}
      />
    </>
  );
}
