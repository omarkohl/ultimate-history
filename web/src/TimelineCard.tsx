import { useStore } from "zustand";
import { PHONE, useMedia } from "./hooks";
import { Chevron, Cross } from "./Icons";
import { isOfNote, type Gaps } from "./lib/gaps";
import { noteHash, viewHash } from "./lib/route";
import type { Card, Link } from "./lib/timeline";
import { setSmallCard, viewStore } from "./lib/view";
import { messages } from "./lib/messages";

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
  const m = messages().time;
  const phone = useMedia(PHONE);
  const smallCard = useStore(viewStore, (s) => s.smallCard);
  const close = (
    <button
      type="button"
      className="quiet"
      aria-label={messages().close}
      title={m.clear}
      onClick={onClose}
    >
      <Cross />
    </button>
  );
  const stepButtons =
    steps &&
    (["previous", "next"] as const).map((way) => (
      <button
        key={way}
        type="button"
        className="step"
        aria-label={m[way]}
        title={way === "next" ? m.nextTitle : m.previousTitle}
        disabled={steps[way] === null}
        onClick={() => {
          onStep(steps[way] ?? "");
        }}
      >
        <Chevron to={way === "next" ? "right" : "left"} />
      </button>
    ));
  if (phone && pinned && smallCard) {
    return (
      <aside
        className="timeline-card is-pinned is-small"
        aria-label={m.selected}
      >
        <button
          type="button"
          className="card-line"
          onClick={() => {
            setSmallCard(false);
          }}
        >
          <span className="sr-only">{m.showMore}</span>
          <Chevron to="up" />
          <span className="card-text">
            <strong>{item.name}</strong> <small>{item.dates}</small>
          </span>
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
      aria-label={m.selected}
    >
      <div className={item.dates === "" ? "card-head is-long" : "card-head"}>
        <strong title={item.name}>{item.name}</strong>
        <div className="card-corner">
          {phone && (
            <button
              type="button"
              className="quiet"
              aria-label={m.showLess}
              onClick={() => {
                setSmallCard(true);
              }}
            >
              <Chevron to="down" />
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
          <ul aria-label={m.questionsAbout}>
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
            {m.related(links.length)}
            {oneWay > 0 && m.oneWay(oneWay)}
            {hidden > 0 && m.hidden(hidden)}
          </span>
          {[...(gaps?.get(item.guid) ?? [])].filter(isOfNote).map((kind) => (
            <span key={kind} className="gap-badge">
              {messages().gaps[kind]}
            </span>
          ))}
        </p>
      </div>
      <div className="timeline-card-actions">
        {!pinned && <p className="hint">{m.keep}</p>}
        {(stepButtons || onJump) && (
          <div className="steps">
            {stepButtons?.[0]}
            {onJump && (
              <button
                type="button"
                className="step"
                aria-label={m.jump}
                title={m.jumpTitle}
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
            title={m.onlyPeriodTitle}
            onClick={only.toggle}
          >
            {m.onlyPeriod}
          </button>
        )}
        <a className="button" href={noteHash(item.id)} title={m.openTitle}>
          {gaps === null ? messages().open : messages().edit}
        </a>
      </div>
    </aside>
  );
}
