import type { ReactNode } from "react";
import { Hint } from "./Hint";
import { MAX_IMPORTANT, type RelationGroup } from "./lib/relations";
import { messages } from "./lib/messages";

interface Props {
  group: RelationGroup;
  note?: string;
  incoming?: boolean;
  children: ReactNode;
}

export function RelationsTitle() {
  const m = messages().relation;
  return (
    <div className="relations-title">
      <h3>{messages().relations}</h3>
      <Hint label={m.about}>
        <p>{m.aboutStar(MAX_IMPORTANT)}</p>
        <p>{m.aboutArrows}</p>
      </Hint>
    </div>
  );
}

export function RelationList({ group, note, incoming, children }: Props) {
  const m = messages().relation;
  const title = m.groups[group.type];
  return (
    <div className={`relation-group is-${group.type}`}>
      <h4>
        {title} <span className="count">{group.relations.length}</span>
        {note !== undefined && group.type !== "card" && (
          <small title={m.room}>{note}</small>
        )}
      </h4>
      <ul
        aria-label={
          incoming && group.type !== "card" ? m.incoming(title) : title
        }
      >
        {children}
      </ul>
    </div>
  );
}
