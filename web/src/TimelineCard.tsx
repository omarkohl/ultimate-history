import { GAP_LABELS, type Gaps } from "./lib/gaps";
import { noteHash } from "./lib/route";
import type { Link, TimelineItem } from "./lib/timeline";

interface Props {
  item: TimelineItem;
  links: Link[];
  /** Related notes that the filters hide. */
  hidden: number;
  gaps: Gaps | null;
  pinned: boolean;
  onOpen: () => void;
  onClose: () => void;
}

export function TimelineCard({
  item,
  links,
  hidden,
  gaps,
  pinned,
  onOpen,
  onClose,
}: Props) {
  const oneWay = links.filter((l) => l.oneWay).length;
  return (
    <aside
      className={pinned ? "timeline-card is-pinned" : "timeline-card"}
      aria-label="Selected note"
    >
      {item.picture !== "" && (
        <img src={`/media/${encodeURIComponent(item.picture)}`} alt="" />
      )}
      <div>
        <strong>{item.name}</strong> <small>{item.dates}</small>
        <p>{item.text}</p>
        <p className="timeline-facts">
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
        {!pinned && <p className="hint">Click the note to keep it selected.</p>}
      </div>
      {pinned && (
        <div className="timeline-card-actions">
          <button
            type="button"
            className="quiet"
            aria-label="Close"
            title="Clear the selection (Esc)"
            onClick={onClose}
          >
            ✕
          </button>
          <a
            className="button"
            href={noteHash(item.id)}
            title="Open this note (Enter or double-click)"
            onClick={(e) => {
              if (!(e.ctrlKey || e.metaKey || e.shiftKey)) {
                e.preventDefault();
                onOpen();
              }
            }}
          >
            {gaps === null ? "Open" : "Edit"}
          </a>
        </div>
      )}
    </aside>
  );
}
