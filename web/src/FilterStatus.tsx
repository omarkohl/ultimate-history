import { toggleTag, tagLabel } from "./lib/tags";
import type { NoteFilter } from "./lib/list";

export interface Chip {
  label: string;
  onRemove: () => void;
}

export function chipsOf<F extends NoteFilter>(
  filter: F,
  onChange: (filter: F) => void,
): Chip[] {
  return [
    ...(filter.text.trim() === ""
      ? []
      : [
          {
            label: `“${filter.text.trim()}”`,
            onRemove: () => {
              onChange({ ...filter, text: "" });
            },
          },
        ]),
    ...filter.tags.map((tag) => ({
      label: tagLabel(tag),
      onRemove: () => {
        onChange({ ...filter, tags: toggleTag(filter.tags, tag) });
      },
    })),
  ];
}

interface Props {
  shown: number;
  total: number;
  chips: Chip[];
  onClear: () => void;
}

/** Always visible while a filter hides notes. */
export function FilterStatus({ shown, total, chips, onClear }: Props) {
  return (
    <div className="filter-status">
      <strong role="status">
        Filter on: {shown} of {total} shown, {total - shown} hidden
      </strong>
      <ul aria-label="Active filters">
        {chips.map((c) => (
          <li key={c.label}>
            {c.label}
            <button
              type="button"
              aria-label={`Remove filter ${c.label}`}
              onClick={c.onRemove}
            >
              ✕
            </button>
          </li>
        ))}
      </ul>
      <button type="button" onClick={onClear}>
        Clear filters
      </button>
    </div>
  );
}
