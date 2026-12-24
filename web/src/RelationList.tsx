import type { ReactNode } from "react";
import { GROUP_TITLES, type RelationGroup } from "./lib/relations";

interface Props {
  group: RelationGroup;
  note?: string;
  incoming?: boolean;
  children: ReactNode;
}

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
