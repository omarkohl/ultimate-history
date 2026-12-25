import { useId, useMemo, useState } from "react";
import { Hint } from "./Hint";
import { TOUCH, useMedia } from "./hooks";
import { moved, optionId, Options } from "./Options";
import { formatYear, type Period } from "./lib/axis";
import { periodLabel, type NamedPeriod } from "./lib/periods";
import { parseYear, yearsToPeriod } from "./lib/years";

interface Props {
  period: Period | null;
  periods: NamedPeriod[];
  /** Notes that match the other filters in this period. */
  count: (period: Period) => number;
  onChange: (period: Period | null) => void;
  onDone: () => void;
}

export function TimeChooser({
  period,
  periods,
  count,
  onChange,
  onDone,
}: Props) {
  const list = useId();
  const touch = useMedia(TOUCH);
  const [active, setActive] = useState(-1);
  const options = useMemo(() => {
    const regions = [...new Set(periods.map((p) => p.region))];
    return regions
      .flatMap((r) => periods.filter((p) => p.region === r))
      .map((p) => ({
        id: p.name,
        group: p.region,
        label: periodLabel(p),
        count: count(p),
        period: p,
      }));
  }, [periods, count]);
  const pick = (index: number) => {
    const chosen = options[index]?.period;
    if (chosen) {
      onChange(chosen.name === period?.name ? null : chosen);
      onDone();
    }
  };
  const [from, setFrom] = useState(period ? formatYear(period.from) : "");
  const [to, setTo] = useState(period ? formatYear(period.to - 1) : "");
  const first = parseYear(from);
  const last = to.trim() === "" ? first : parseYear(to);
  const valid = first !== null && last !== null;
  return (
    <form
      className="years"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) {
          onChange(yearsToPeriod(first, last));
          onDone();
        }
      }}
    >
      <label>
        From
        <input
          autoFocus={!touch}
          aria-controls={list}
          aria-activedescendant={
            active >= 0 ? optionId(list, active) : undefined
          }
          onKeyDown={(e) => {
            const next = moved(e.key, active, options.length);
            if (next !== null) {
              e.preventDefault();
              setActive(next);
            } else if (e.key === "Enter" && active >= 0) {
              e.preventDefault();
              pick(active);
            }
          }}
          placeholder="500 BCE"
          value={from}
          aria-invalid={from.trim() !== "" && first === null}
          onChange={(e) => {
            setActive(-1);
            setFrom(e.target.value);
          }}
        />
      </label>
      <label>
        To
        <input
          placeholder="1815"
          value={to}
          aria-invalid={to.trim() !== "" && last === null}
          onChange={(e) => {
            setTo(e.target.value);
          }}
        />
      </label>
      <button type="submit" disabled={!valid}>
        Show
      </button>
      <Hint label="About the years">
        <p>Write 1815, 44 BCE or 7 million BCE.</p>
        <p>
          On the timeline you can also {touch ? "tap" : "drag over"} the bar
          with the years.
        </p>
      </Hint>
      <Options
        id={list}
        label="Periods of history"
        options={options}
        chosen={period?.name === undefined ? [] : [period.name]}
        active={active}
        headings
        onPick={pick}
      />
    </form>
  );
}
