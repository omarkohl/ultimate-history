import { useStore } from "zustand";
import { PHONE, useMedia } from "./hooks";
import { GAP_LABELS, type Gaps } from "./lib/gaps";
import { noteHash, viewHash } from "./lib/route";
import type { Card, Link } from "./lib/timeline";
import { setSmallCard, viewStore } from "./lib/view";

/** What the card shows of a note; a question has no dates and no place. */
export interface CardNote {
  guid: string;
  id: string;
  name: string;
  dates: string;
  text: string;
  picture: string;
  cards: Card[];
}

interface Props {
  item: CardNote;
  links: Link[];
  /** Related notes that the filters hide. */
  hidden: number;
  /** Why the note itself is not on the timeline. */
  absent: string | null;
  gaps: Gaps | null;
  pinned: boolean;
  /** Scrolls the time axis to the note; null when it has no bar now. */
  onJump: (() => void) | null;
  /** The neighbors in time; null when the note itself has no bar. */
  steps: Record<"previous" | "next", string | null> | null;
  onStep: (guid: string) => void;
  /** The filter for the time of a named period. */
  only: { on: boolean; toggle: () => void } | null;
  onClose: () => void;
}

export function TimelineCard({
  item,
  links,
  hidden,
  absent,
  gaps,
  pinned,
  onJump,
  steps,
  onStep,
  only,
  onClose,
}: Props) {
  const phone = useMedia(PHONE);
  const smallCard = useStore(viewStore, (s) => s.smallCard);
  const close = (
    <button
      type="button"
      className="quiet"
      aria-label="Close"
      title="Clear the selection (Esc)"
      onClick={onClose}
    >
      ✕
    </button>
  );
  const stepButtons =
    steps &&
    (["previous", "next"] as const).map((way) => (
      <button
        key={way}
        type="button"
        className="step"
        aria-label={
          way === "next" ? "Next note in time" : "Previous note in time"
        }
        title={
          way === "next" ? "Next note in time (→)" : "Previous note in time (←)"
        }
        disabled={steps[way] === null}
        onClick={() => {
          onStep(steps[way] ?? "");
        }}
      >
        {way === "next" ? "›" : "‹"}
      </button>
    ));
  if (phone && pinned && smallCard) {
    return (
      <aside
        className="timeline-card is-pinned is-small"
        aria-label="Selected note"
      >
        <button
          type="button"
          className="card-line"
          onClick={() => {
            setSmallCard(false);
          }}
        >
          <span className="sr-only">Show more about</span>
          <span aria-hidden="true">▴</span>
          <strong>{item.name}</strong> <small>{item.dates}</small>
        </button>
        {stepButtons}
        {close}
      </aside>
    );
  }
  const oneWay = links.filter((l) => l.oneWay).length;
  return (
    <aside
      className={pinned ? "timeline-card is-pinned" : "timeline-card"}
      aria-label="Selected note"
    >
      <div className={item.dates === "" ? "card-head is-long" : "card-head"}>
        <strong title={item.name}>{item.name}</strong>
        <div className="card-corner">
          {phone && (
            <button
              type="button"
              className="quiet"
              aria-label="Show less"
              onClick={() => {
                setSmallCard(true);
              }}
            >
              ▾
            </button>
          )}
          {close}
        </div>
      </div>
      {item.picture !== "" && (
        <img src={`/media/${encodeURIComponent(item.picture)}`} alt="" />
      )}
      <div>
        {item.dates !== "" && <small>{item.dates}</small>}
        <p>{item.text}</p>
        {item.cards.length > 0 && (
          <ul aria-label="Questions about this note">
            {item.cards.map((c) => (
              <li key={c.guid}>
                <a href={viewHash(true, c.id)}>{c.title}</a>
              </li>
            ))}
          </ul>
        )}
        <p className="timeline-facts">
          {absent !== null && <span className="gap-badge">{absent}</span>}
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
      <div className="timeline-card-actions">
        {!pinned && <p className="hint">Click the note to keep it here.</p>}
        {(stepButtons || onJump) && (
          <div className="steps">
            {stepButtons?.[0]}
            {onJump && (
              <button
                type="button"
                className="step"
                aria-label="Jump to it"
                title="Scroll the timeline to this note"
                onClick={onJump}
              >
                <svg
                  viewBox="0 0 16 16"
                  width="14"
                  height="14"
                  aria-hidden="true"
                >
                  <circle cx="8" cy="8" r="4.5" />
                  <path d="M8 1v4M8 11v4M1 8h4M11 8h4" />
                </svg>
              </button>
            )}
            {stepButtons?.[1]}
          </div>
        )}
        {only && (
          <button
            type="button"
            aria-pressed={only.on}
            title="Filter the notes by the years of this period"
            onClick={only.toggle}
          >
            Only this period
          </button>
        )}
        <a
          className="button"
          href={noteHash(item.id)}
          title="Open this note in the list (Enter or double-click)"
        >
          {gaps === null ? "Open" : "Edit"}
        </a>
      </div>
    </aside>
  );
}
