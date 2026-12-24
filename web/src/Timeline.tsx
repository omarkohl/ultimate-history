import { useCallback, useMemo, useRef, useState } from "react";
import { TimeAxis } from "./TimeAxis";
import { TimelineCard } from "./TimelineCard";
import type { Note, Relation } from "./lib/api";
import { useStore } from "zustand";
import { buildLogAxis, inPeriod } from "./lib/axis";
import {
  filterNotes,
  isCard,
  type FilterContext,
  type NoteFilter,
} from "./lib/filter";
import { noteHash, viewHash } from "./lib/route";
import { plainText, titleOf } from "./lib/text";
import type { NamedPeriod } from "./lib/periods";
import { buildTimeline, onAxis, type Link } from "./lib/timeline";
import { setFilter, setScaling, viewStore } from "./lib/view";

const NO_LINKS: Link[] = [];
const NEXT_YEAR = new Date().getFullYear() + 1;

interface Props {
  notes: Note[];
  relations: Relation[];
  context: FilterContext;
  periods: NamedPeriod[];
  filter: NoteFilter;
  selected: Note | null;
  curating: boolean;
}

export function Timeline({
  notes,
  relations,
  context,
  periods,
  filter,
  selected,
  curating,
}: Props) {
  const { period } = filter;
  const view = useRef<HTMLElement>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [seen, setSeen] = useState(selected);
  if (seen !== selected) {
    setSeen(selected);
    setHovered(null);
  }

  const scaling = useStore(viewStore, (s) => s.scaling);
  const linear = useMemo(
    () => buildTimeline(notes, relations),
    [notes, relations],
  );
  const timeline = useMemo(() => {
    const first = Math.min(
      ...[linear.items[0]?.start, periods[0]?.from, 1].map((y) => y ?? 1),
    );
    return scaling === "linear"
      ? linear
      : onAxis(linear, buildLogAxis(first, NEXT_YEAR));
  }, [linear, periods, scaling]);
  const byGuid = useMemo(
    () => new Map(timeline.items.map((i) => [i.guid, i])),
    [timeline],
  );
  const matching = useMemo(
    () =>
      new Set(
        filterNotes(notes, { ...filter, period: null }, context).map(
          (n) => n.guid,
        ),
      ),
    [notes, filter, context],
  );
  // A question has no place of its own: its notes stand for it.
  const anyPeriod = useMemo(
    () =>
      timeline.items
        .map((i) => ({
          ...i,
          cards: i.cards.filter((c) => matching.has(c.guid)),
        }))
        .filter((i) => matching.has(i.guid) || i.cards.length > 0),
    [timeline, matching],
  );
  const items = useMemo(
    () =>
      period === null
        ? anyPeriod
        : anyPeriod.filter((i) => inPeriod(i, period)),
    [anyPeriod, period],
  );
  const shown = useMemo(() => new Set(items.map((i) => i.guid)), [items]);
  const undated = timeline.undated.filter((n) => matching.has(n.guid));

  const active = selected?.guid ?? hovered;
  const placed = active === null ? undefined : byGuid.get(active);
  const activeItem =
    placed ??
    (selected && {
      guid: selected.guid,
      id: selected.id,
      name: titleOf(selected),
      dates: "",
      text: plainText(
        selected.answer || selected.known_for || selected.summary,
      ),
      picture: selected.picture,
      cards: [],
    });
  const links = timeline.links.get(activeItem?.guid ?? "") ?? NO_LINKS;
  const related = useMemo(
    () => new Map(links.map((l) => [l.guid, l])),
    [links],
  );

  const select = useCallback(
    (guid: string | null) => {
      const id = guid === null ? null : (byGuid.get(guid)?.id ?? null);
      window.location.replace(viewHash(true, id));
    },
    [byGuid],
  );
  const open = useCallback(
    (guid: string) => {
      const item = byGuid.get(guid);
      if (item) {
        window.location.hash = noteHash(item.id);
      }
    },
    [byGuid],
  );

  const jumpTo = [activeItem?.guid ?? "", ...links.map((l) => l.guid)].find(
    (guid, i) =>
      shown.has(guid) && (i === 0 || isCard(selected?.type ?? "person")),
  );
  const jump = (guid: string) => {
    const bar = view.current?.querySelector<HTMLElement>(
      `[data-guid="${CSS.escape(guid)}"]`,
    );
    if (!bar) {
      select(guid);
      return;
    }
    bar.scrollIntoView({ block: "center", inline: "center" });
    bar.focus({ preventScroll: true });
  };

  return (
    <section ref={view} className="timeline" aria-label="Timeline">
      <div className="timeline-view">
        {items.length === 0 && (
          <p className="timeline-empty">No note matches the filters.</p>
        )}
        <TimeAxis
          key={scaling}
          timeline={timeline}
          periods={periods}
          scaling={scaling}
          onScaling={setScaling}
          items={items}
          anyPeriod={anyPeriod}
          selected={selected?.guid ?? null}
          active={active}
          related={related}
          onActive={setHovered}
          onSelect={select}
          onOpen={open}
          period={period}
          onPeriod={(next) => {
            setFilter({ ...filter, period: next });
          }}
        />
        {undated.length > 0 && period === null && (
          <span
            className="timeline-undated"
            title={undated.map((n) => titleOf(n)).join("\n")}
          >
            {undated.length} not shown: no start date
          </span>
        )}
        {activeItem && (
          <TimelineCard
            item={activeItem}
            links={links}
            hidden={links.filter((l) => !shown.has(l.guid)).length}
            absent={
              placed
                ? shown.has(placed.guid)
                  ? null
                  : "Hidden by the filters"
                : selected && isCard(selected.type)
                  ? "Shown at its related notes"
                  : "Not on the timeline: no start date"
            }
            gaps={curating ? context.gaps : null}
            pinned={selected !== null}
            onJump={
              jumpTo === undefined
                ? null
                : () => {
                    jump(jumpTo);
                  }
            }
            onClose={() => {
              select(null);
            }}
          />
        )}
      </div>
    </section>
  );
}
