import { useCallback, useMemo, useState } from "react";
import { useStore } from "zustand";
import { TimelineCard } from "./TimelineCard";
import { TimeAxis } from "./TimeAxis";
import { FilterBox } from "./FilterBox";
import { chipsOf, FilterStatus } from "./FilterStatus";
import type { Note, Relation } from "./lib/api";
import { formatPeriod } from "./lib/axis";
import {
  viewStore,
  isViewFiltered,
  NO_VIEW_FILTER,
  type ViewFilter,
} from "./lib/view";
import {
  countGaps,
  findGaps,
  GAP_HINTS,
  GAP_LABELS,
  type GapKind,
} from "./lib/gaps";
import { filterNotes } from "./lib/list";
import { tagGroups } from "./lib/tags";
import { buildTimeline, inPeriod, type Link } from "./lib/timeline";

const setFilter = (filter: ViewFilter) => {
  viewStore.setState({ filter });
};
const GAP_KINDS = Object.keys(GAP_LABELS) as GapKind[];
const NO_LINKS: Link[] = [];

interface Props {
  notes: Note[];
  relations: Relation[];
  curating: boolean;
  onOpen: (id: string) => void;
}

export function Timeline({ notes, relations, curating, onOpen }: Props) {
  const filter = useStore(viewStore, (s) => s.filter);
  const { period, gap } = filter;
  const [hovered, setHovered] = useState<string | null>(null);
  const [pinned, setPinned] = useState(() => viewStore.getState().focus);

  const timeline = useMemo(
    () => buildTimeline(notes, relations),
    [notes, relations],
  );
  const byGuid = useMemo(
    () => new Map(timeline.items.map((i) => [i.guid, i])),
    [timeline],
  );
  const gaps = useMemo(() => findGaps(notes, relations), [notes, relations]);
  const counts = useMemo(
    () => countGaps(new Map([...gaps].filter(([guid]) => byGuid.has(guid)))),
    [gaps, byGuid],
  );
  const tags = useMemo(
    () => tagGroups(notes.filter((n) => byGuid.has(n.guid))),
    [notes, byGuid],
  );
  const anyPeriod = useMemo(() => {
    const shown = new Set(filterNotes(notes, filter).map((n) => n.guid));
    return timeline.items.filter(
      (i) => shown.has(i.guid) && (gap === null || gaps.get(i.guid)?.has(gap)),
    );
  }, [notes, timeline, gaps, filter, gap]);
  const items = useMemo(
    () =>
      period === null
        ? anyPeriod
        : anyPeriod.filter((i) => inPeriod(i, period)),
    [anyPeriod, period],
  );
  const shownGaps = GAP_KINDS.filter((k) => counts[k] > 0 || gap === k);
  const chips = [
    ...chipsOf(filter, setFilter),
    ...(period === null
      ? []
      : [
          {
            label: formatPeriod(period),
            onRemove: () => {
              setFilter({ ...filter, period: null });
            },
          },
        ]),
    ...(gap === null
      ? []
      : [
          {
            label: GAP_LABELS[gap],
            onRemove: () => {
              setFilter({ ...filter, gap: null });
            },
          },
        ]),
  ];

  const shownGuids = useMemo(() => new Set(items.map((i) => i.guid)), [items]);
  const isPinned = pinned !== null && byGuid.has(pinned);
  const active = isPinned ? pinned : hovered;
  const activeItem = active === null ? undefined : byGuid.get(active);
  const links = timeline.links.get(activeItem?.guid ?? "") ?? NO_LINKS;
  const related = useMemo(
    () => new Map(links.map((l) => [l.guid, l])),
    [links],
  );

  const open = useCallback(
    (guid: string) => {
      const item = byGuid.get(guid);
      if (item) {
        viewStore.setState({ focus: guid });
        onOpen(item.id);
      }
    },
    [byGuid, onOpen],
  );

  const pin = (guid: string | null) => {
    setPinned(guid);
    setHovered(null);
    if (guid !== null) {
      viewStore.setState({ focus: guid });
    }
  };

  return (
    <section className="timeline" aria-label="Timeline">
      <div className="timeline-bar">
        <FilterBox
          filter={filter}
          groups={tags}
          shown={items.length}
          onChange={setFilter}
        />
        {curating && shownGaps.length > 0 && (
          <div role="group" aria-label="Data gaps" className="timeline-gaps">
            <span>To do:</span>
            {shownGaps.map((kind) => (
              <button
                key={kind}
                type="button"
                aria-pressed={gap === kind}
                title={GAP_HINTS[kind]}
                onClick={() => {
                  setFilter({ ...filter, gap: gap === kind ? null : kind });
                }}
              >
                {GAP_LABELS[kind]} <span className="count">{counts[kind]}</span>
              </button>
            ))}
          </div>
        )}
        <span className="timeline-total">
          {timeline.items.length} notes
          {timeline.undated.length > 0 && (
            <span title={timeline.undated.map((n) => n.name).join("\n")}>
              , {timeline.undated.length} more without a date
            </span>
          )}
        </span>
      </div>
      {isViewFiltered(filter) && (
        <FilterStatus
          shown={items.length}
          total={timeline.items.length}
          chips={chips}
          onClear={() => {
            setFilter(NO_VIEW_FILTER);
          }}
        />
      )}
      <div
        className="timeline-view"
        onKeyDown={(e) => {
          if (e.key === "Escape" && isPinned) {
            e.stopPropagation();
            pin(null);
          }
        }}
      >
        {items.length === 0 && (
          <p className="timeline-empty">No note matches the filters.</p>
        )}
        <TimeAxis
          timeline={timeline}
          items={items}
          anyPeriod={anyPeriod}
          active={active}
          related={related}
          onActive={setHovered}
          onPin={pin}
          onOpen={open}
          period={period}
          onPeriod={(next) => {
            setFilter({ ...filter, period: next });
          }}
        />
        {activeItem && (
          <TimelineCard
            item={activeItem}
            links={links}
            hidden={links.filter((l) => !shownGuids.has(l.guid)).length}
            gaps={curating ? gaps : null}
            pinned={isPinned}
            onOpen={() => {
              open(activeItem.guid);
            }}
            onClose={() => {
              pin(null);
            }}
          />
        )}
      </div>
    </section>
  );
}
