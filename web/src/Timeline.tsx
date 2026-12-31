import { useCallback, useMemo, useRef, useState } from "react";
import { TimeAxis, type TimeAxisHandle } from "./TimeAxis";
import { TimelineCard } from "./TimelineCard";
import type { Note, Relation } from "./lib/api";
import { useStore } from "zustand";
import { formatPeriod, inPeriod } from "./lib/axis";
import {
  filterNotes,
  isCard,
  type FilterContext,
  type NoteFilter,
} from "./lib/filter";
import { noteHash, viewHash } from "./lib/route";
import { THIS_YEAR } from "./lib/spans";
import { plainText, titleOf } from "./lib/text";
import type { NamedPeriod } from "./lib/periods";
import { buildTimeline, type Link } from "./lib/timeline";
import { setFilter, setScaling, viewStore } from "./lib/view";
import { messages } from "./lib/messages";

const NO_LINKS: Link[] = [];

interface Props {
  /** The place above the filters for the strip with all time. */
  bar: HTMLElement;
  notes: Note[];
  relations: Relation[];
  context: FilterContext;
  periods: NamedPeriod[];
  filter: NoteFilter;
  selected: Note | null;
  curating: boolean;
}

export function Timeline({
  bar,
  notes,
  relations,
  context,
  periods,
  filter,
  selected,
  curating,
}: Props) {
  const { period } = filter;
  const axis = useRef<TimeAxisHandle>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const [seen, setSeen] = useState(selected);
  if (seen !== selected) {
    setSeen(selected);
    setHovered(null);
  }

  const scaling = useStore(viewStore, (s) => s.scaling);
  const timeline = useMemo(
    () => buildTimeline(notes, relations, THIS_YEAR),
    [notes, relations],
  );
  const oldest = Math.min(
    timeline.items[0]?.start ?? 1,
    periods[0]?.from ?? 1,
    1,
  );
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
  const eras = useMemo(
    () => periods.filter((p) => matching.has(p.guid)),
    [periods, matching],
  );
  const shown = useMemo(
    () => new Set([...items, ...eras].map((i) => i.guid)),
    [items, eras],
  );
  const undated = timeline.undated.filter((n) => matching.has(n.guid));

  const active = selected?.guid ?? hovered;
  const era = periods.find((p) => p.guid === selected?.guid);
  const placed = active === null ? undefined : byGuid.get(active);
  const activeItem =
    placed ??
    (selected && {
      guid: selected.guid,
      id: selected.id,
      name: titleOf(selected),
      dates: era ? formatPeriod(era) : "",
      text: plainText(
        selected.answer || selected.known_for || selected.summary,
      ),
      picture: selected.picture,
      cards: (timeline.cards.get(selected.guid) ?? []).filter((c) =>
        matching.has(c.guid),
      ),
    });
  const links = timeline.links.get(activeItem?.guid ?? "") ?? NO_LINKS;
  const related = useMemo(
    () => new Map(links.map((l) => [l.guid, l])),
    [links],
  );

  const select = useCallback(
    (guid: string | null) => {
      const note =
        guid === null
          ? undefined
          : (byGuid.get(guid) ?? periods.find((p) => p.guid === guid));
      window.location.replace(viewHash(true, note?.id ?? null));
    },
    [byGuid, periods],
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

  const at = items.findIndex((i) => i.guid === active);
  const onlyEra = era !== undefined && era.name === period?.name;

  const m = messages().time;
  return (
    <section className="timeline" aria-label={messages().timeline}>
      <div className="timeline-view">
        {items.length === 0 && eras.length === 0 && (
          <p className="timeline-empty">{m.noMatch}</p>
        )}
        <TimeAxis
          key={scaling}
          ref={axis}
          bar={bar}
          oldest={oldest}
          now={THIS_YEAR + 1}
          periods={eras}
          scaling={scaling}
          onScaling={setScaling}
          items={items}
          selected={selected?.guid ?? null}
          active={active}
          related={related}
          onActive={setHovered}
          onSelect={select}
          onOpen={open}
          period={period}
        />
        {undated.length > 0 && period === null && (
          <span
            className="timeline-undated"
            title={undated.map((n) => titleOf(n)).join("\n")}
          >
            {m.undated(undated.length)}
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
                  : m.hiddenByFilters
                : era
                  ? null
                  : selected && isCard(selected.type)
                    ? m.atRelated
                    : m.noDate
            }
            gaps={curating ? context.gaps : null}
            pinned={selected !== null}
            onJump={
              jumpTo === undefined
                ? null
                : () => {
                    axis.current?.show(jumpTo);
                  }
            }
            steps={
              at === -1
                ? null
                : {
                    previous: items[at - 1]?.guid ?? null,
                    next: items[at + 1]?.guid ?? null,
                  }
            }
            onStep={(guid) => axis.current?.step(guid)}
            only={
              era
                ? {
                    on: onlyEra,
                    toggle: () => {
                      setFilter({ ...filter, period: onlyEra ? null : era });
                    },
                  }
                : null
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
