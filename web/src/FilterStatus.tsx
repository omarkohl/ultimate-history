import { PHONE, useMedia } from "./hooks";
import { NO_FILTER, toggled, type NoteFilter } from "./lib/filter";
import { periodLabel } from "./lib/periods";
import { tagLabel, type TagNames } from "./lib/tags";
import { messages } from "./lib/messages";

interface Chip {
  label: string;
  without: NoteFilter;
}

function chipsOf(filter: NoteFilter, names: TagNames): Chip[] {
  const text = filter.text.trim();
  return [
    ...(text === ""
      ? []
      : [{ label: `“${text}”`, without: { ...filter, text: "" } }]),
    ...filter.types.map((type) => ({
      label: messages().types[type],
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
      label: tagLabel(tag, names),
      without: { ...filter, tags: toggled(filter.tags, tag) },
    })),
    ...(filter.gap === null
      ? []
      : [
          {
            label: messages().gaps[filter.gap],
            without: { ...filter, gap: null },
          },
        ]),
  ];
}

interface Props {
  filter: NoteFilter;
  shown: number;
  total: number;
  tagNames: TagNames;
  onChange: (filter: NoteFilter) => void;
}

/** Always visible while a filter hides notes. */
export function FilterStatus({
  filter,
  shown,
  total,
  tagNames,
  onChange,
}: Props) {
  const m = messages().filter;
  const phone = useMedia(PHONE);
  return (
    <div className="filter-status">
      <strong role="status">
        {phone ? m.of(shown, total) : m.status(shown, total)}
      </strong>
      <ul aria-label={m.active}>
        {chipsOf(filter, tagNames).map((c) => (
          <li key={c.label}>
            {c.label}
            <button
              type="button"
              className="removes"
              aria-label={m.remove(c.label)}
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
        {phone ? m.clear : m.clearAll}
      </button>
    </div>
  );
}
