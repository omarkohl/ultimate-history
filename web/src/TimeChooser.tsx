import { useState } from "react";
import { formatYear, type Period } from "./lib/axis";
import { parseYear, yearsToPeriod } from "./lib/years";

interface Props {
  period: Period | null;
  onChange: (period: Period | null) => void;
  onDone: () => void;
}

export function TimeChooser({ period, onChange, onDone }: Props) {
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
          autoFocus
          placeholder="500 BCE"
          value={from}
          aria-invalid={from.trim() !== "" && first === null}
          onChange={(e) => {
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
      <p className="popup-hint">
        1815, 44 BCE or 7 million BCE. On the timeline you can also drag over
        the bar with the years.
      </p>
    </form>
  );
}
