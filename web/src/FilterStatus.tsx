import { NO_FILTER, toggled, TYPE_LABELS, type NoteFilter } from "./lib/filter";
import { GAP_LABELS } from "./lib/gaps";
import { periodLabel } from "./lib/periods";
import { tagLabel } from "./lib/tags";

interface Chip {
  label: string;
  without: NoteFilter;
}

function chipsOf(filter: NoteFilter): Chip[] {
  const text = filter.text.trim();
  return [
    ...(text === ""
      ? []
      : [{ label: `“${text}”`, without: { ...filter, text: "" } }]),
    ...filter.types.map((type) => ({
      label: TYPE_LABELS[type],
      without: { ...filter, types: toggled(filter.types, type) },
    })),
    ...(filter.period === null
      ? []
      : [
          {
            label: periodLabel(filter.period),
            without: { ...filter, period: null },
          },
        ]),
    ...filter.tags.map((tag) => ({
      label: tagLabel(tag),
      without: { ...filter, tags: toggled(filter.tags, tag) },
    })),
    ...(filter.gap === null
      ? []
      : [{ label: GAP_LABELS[filter.gap], without: { ...filter, gap: null } }]),
  ];
}

interface Props {
  filter: NoteFilter;
  shown: number;
  total: number;
  onChange: (filter: NoteFilter) => void;
}

/** Always visible while a filter hides notes. */
export function FilterStatus({ filter, shown, total, onChange }: Props) {
  return (
    <div className="filter-status">
      <strong role="status">
        Filter on: {shown} of {total} shown, {total - shown} hidden
      </strong>
      <ul aria-label="Active filters">
        {chipsOf(filter).map((c) => (
          <li key={c.label}>
            {c.label}
            <button
              type="button"
              aria-label={`Remove filter ${c.label}`}
              onClick={() => {
                onChange(c.without);
              }}
            >
              ✕
            </button>
          </li>
        ))}
      </ul>
      <button
        type="button"
        onClick={() => {
          onChange(NO_FILTER);
        }}
      >
        Clear filters
      </button>
    </div>
  );
}
