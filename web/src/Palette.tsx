import { useMemo, useState } from "react";
import { useDialogFocus } from "./hooks";
import type { Note } from "./lib/api";
import {
  paletteEntries,
  searchPalette,
  type PaletteAction,
  type PaletteEntry,
} from "./lib/search";
import { messages } from "./lib/messages";

interface Props {
  notes: Note[];
  actions: PaletteAction[];
  onPick: (entry: PaletteEntry) => void;
  onClose: () => void;
}

const optionId = (e: PaletteEntry) => `palette-${e.kind}-${e.id}`;

export function Palette({ notes, actions, onPick, onClose }: Props) {
  const m = messages().palette;
  const dialog = useDialogFocus();
  const [query, setQuery] = useState("");
  const [index, setIndex] = useState(0);
  const entries = useMemo(
    () => paletteEntries(notes, actions),
    [notes, actions],
  );
  const hits = searchPalette(entries, query);
  const active = hits[Math.min(index, hits.length - 1)];

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setIndex(Math.min(index + 1, hits.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setIndex(Math.max(index - 1, 0));
    } else if (e.key === "Enter" && !e.ctrlKey && active) {
      e.preventDefault();
      onPick(active);
    } else if (e.key === "Escape") {
      e.stopPropagation();
      onClose();
    }
  };

  return (
    <div className="overlay" onClick={onClose}>
      <div
        className="dialog"
        ref={dialog}
        role="dialog"
        aria-modal="true"
        aria-label={m.title}
        onClick={(e) => {
          e.stopPropagation();
        }}
      >
        <input
          role="combobox"
          aria-expanded="true"
          aria-controls="palette-list"
          aria-activedescendant={active ? optionId(active) : undefined}
          aria-label={m.search}
          placeholder={m.placeholder}
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setIndex(0);
          }}
          onKeyDown={onKeyDown}
        />
        <ul role="listbox" id="palette-list">
          {hits.map((h) => (
            <li
              key={optionId(h)}
              id={optionId(h)}
              role="option"
              aria-selected={h === active}
              onClick={() => {
                onPick(h);
              }}
            >
              {h.label} <small>{h.detail}</small>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
