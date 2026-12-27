import { useId, useMemo, useState } from "react";
import { Hint } from "./Hint";
import { TOUCH, useMedia } from "./hooks";
import { moved, optionId, Options } from "./Options";
import { categoryOf, findTags, type TagGroup } from "./lib/tags";
import { messages } from "./lib/messages";

interface Props {
  groups: TagGroup[];
  chosen: string[];
  onToggle: (tag: string) => void;
}

export function TagChooser({ groups, chosen, onToggle }: Props) {
  const m = messages().filter;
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
          aria-label={m.searchTags}
          aria-expanded="true"
          aria-controls={list}
          aria-activedescendant={
            current >= 0 ? optionId(list, current) : undefined
          }
          placeholder={m.searchTags}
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
        <Hint label={m.tagsHint}>
          <p>{m.tagsHint1}</p>
          <p>{m.tagsHint2}</p>
        </Hint>
      </div>
      {options.length === 0 && <p className="popup-hint">{m.noTag}</p>}
      <Options
        id={list}
        label={messages().tags}
        options={options}
        chosen={chosen}
        active={current}
        headings
        onPick={pick}
      />
    </>
  );
}
