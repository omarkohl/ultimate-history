import type { ReactNode } from "react";

interface ArrowProps {
  title: string;
  left: boolean;
}

export function Arrow({ title, left }: ArrowProps) {
  return (
    <span className="arrow" role="img" aria-label={title} title={title}>
      <svg viewBox="0 0 16 16" aria-hidden="true">
        <path
          d={
            left
              ? "M12 8H4M7.5 4.5 4 8l3.5 3.5"
              : "M4 8h8M8.5 4.5 12 8l-3.5 3.5"
          }
        />
      </svg>
    </span>
  );
}

interface WayProps {
  /** The open note. */
  here: string;
  other: string;
  direction: "to" | "from";
  children: ReactNode;
}

/** One direction of a relation: its arrow and its description. */
export function Way({ here, other, direction, children }: WayProps) {
  const from = direction === "from";
  return (
    <div className="way">
      <Arrow
        left={from}
        title={from ? `${other} → ${here}` : `${here} → ${other}`}
      />
      {children}
    </div>
  );
}
