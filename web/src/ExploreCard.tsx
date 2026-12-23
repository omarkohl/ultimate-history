import { GAP_LABELS, type Gaps } from "./lib/gaps";
import type { Link, TimelineItem } from "./lib/timeline";

interface Props {
  item: TimelineItem;
  links: Link[];
  /** Related notes that the filters hide. */
  hidden: number;
  gaps: Gaps | null;
}

export function ExploreCard({ item, links, hidden, gaps }: Props) {
  const oneWay = links.filter((l) => l.oneWay).length;
  return (
    <aside className="explore-card" aria-label="Selected note">
      {item.picture !== "" && (
        <img src={`/media/${encodeURIComponent(item.picture)}`} alt="" />
      )}
      <div>
        <strong>{item.name}</strong> <small>{item.dates}</small>
        <p>{item.text}</p>
        <p className="explore-facts">
          <span>
            {links.length} related{oneWay > 0 && `, ${String(oneWay)} one-way`}
            {hidden > 0 && `, ${String(hidden)} hidden by the filters`}
          </span>
          {[...(gaps?.get(item.guid) ?? [])].map((kind) => (
            <span key={kind} className="gap-badge">
              {GAP_LABELS[kind]}
            </span>
          ))}
        </p>
      </div>
    </aside>
  );
}
