export interface Option {
  id: string;
  group: string;
  label: string;
  count: number | null;
}

interface Props {
  id: string;
  label: string;
  options: Option[];
  chosen: string[];
  active: number;
  /** Headings for the groups; without them each option names its group. */
  headings: boolean;
  onPick: (index: number) => void;
}

export const optionId = (list: string, i: number) => `${list}-${String(i)}`;

/** Arrow keys move `active`; the other keys are left to the caller. */
export function moved(
  key: string,
  active: number,
  count: number,
): number | null {
  return key === "ArrowDown"
    ? Math.min(active + 1, count - 1)
    : key === "ArrowUp"
      ? Math.max(active - 1, -1)
      : null;
}

export function Options({
  id,
  label,
  options,
  chosen,
  active,
  headings,
  onPick,
}: Props) {
  return (
    <ul role="listbox" id={id} aria-label={label} aria-multiselectable="true">
      {options.map((o, i) => {
        const selected = chosen.includes(o.id);
        return (
          <li
            key={o.id}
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
              onPick(i);
            }}
          >
            {headings && options[i - 1]?.group !== o.group && (
              <strong>{o.group}</strong>
            )}
            <span className="option">
              <span className="check" aria-hidden="true">
                {selected ? "✓" : ""}
              </span>
              <span>
                {!headings && <small>{o.group}: </small>}
                {o.label}
              </span>
              {o.count !== null && <small className="count">{o.count}</small>}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
