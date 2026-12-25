import type { ReactNode } from "react";
import { Hint } from "./Hint";
import {
  GROUP_TITLES,
  MAX_IMPORTANT,
  type RelationGroup,
} from "./lib/relations";

interface Props {
  group: RelationGroup;
  note?: string;
  incoming?: boolean;
  children: ReactNode;
}

export const RelationsTitle = () => (
  <div className="relations-title">
    <h3>Relations</h3>
    <Hint label="About relations">
      <p>
        Relations with a ★ are on the Anki card: at most {String(MAX_IMPORTANT)}{" "}
        persons, events and periods each.
      </p>
      <p>
        → goes from this note to the other one, ← is the relation back. They can
        have different texts.
      </p>
    </Hint>
  </div>
);

export function RelationList({ group, note, incoming, children }: Props) {
  const title = GROUP_TITLES[group.type];
  return (
    <div className={`relation-group is-${group.type}`}>
      <h4>
        {title} <span className="count">{group.relations.length}</span>
        {note !== undefined && group.type !== "card" && (
          <small title="Important ones; the Anki card has room for this many">
            {note}
          </small>
        )}
      </h4>
      <ul
        aria-label={
          incoming && group.type !== "card"
            ? `${title} that relate to this note`
            : title
        }
      >
        {children}
      </ul>
    </div>
  );
}
