import { lazy, Suspense, useCallback, useMemo, useState } from "react";
import { useStore } from "zustand";
import { ExploreCard } from "./ExploreCard";
import type { Note, Relation } from "./lib/api";
import { exploreStore } from "./lib/explore";
import { countGaps, findGaps, GAP_LABELS, type GapKind } from "./lib/gaps";
import { filterNotes } from "./lib/list";
import { exploreHash, type ExploreView } from "./lib/route";
import { tagGroups } from "./lib/tags";
import { buildTimeline, type Link } from "./lib/timeline";

const VIEWS = {
  timeline: {
    label: "Timeline",
    View: lazy(() => import("./ExploreTimeline")),
  },
  flow: { label: "React Flow", View: lazy(() => import("./ExploreFlow")) },
  cytoscape: {
    label: "Cytoscape.js",
    View: lazy(() => import("./ExploreCytoscape")),
  },
};
const VIEW_NAMES = Object.keys(VIEWS) as ExploreView[];
const GAP_KINDS = Object.keys(GAP_LABELS) as GapKind[];
const NO_LINKS: Link[] = [];

interface Props {
  view: ExploreView;
  notes: Note[];
  relations: Relation[];
  onOpen: (id: string) => void;
}

export function Explore({ view, notes, relations, onOpen }: Props) {
  const text = useStore(exploreStore, (s) => s.text);
  const tag = useStore(exploreStore, (s) => s.tag);
  const gap = useStore(exploreStore, (s) => s.gap);
  const [active, setActive] = useState<string | null>(null);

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
  const items = useMemo(() => {
    const shown = new Set(filterNotes(notes, { text, tag }).map((n) => n.guid));
    return timeline.items.filter(
      (i) => shown.has(i.guid) && (gap === null || gaps.get(i.guid)?.has(gap)),
    );
  }, [notes, timeline, gaps, text, tag, gap]);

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
        exploreStore.setState({ focus: guid });
        onOpen(item.id);
      }
    },
    [byGuid, onOpen],
  );
  const { View } = VIEWS[view];

  return (
    <section className="explore" aria-label="Explore">
      <div className="explore-bar">
        <nav aria-label="View">
          {VIEW_NAMES.map((name) => (
            <a
              key={name}
              href={exploreHash(name)}
              aria-current={name === view ? "true" : undefined}
            >
              {VIEWS[name].label}
            </a>
          ))}
        </nav>
        <input
          type="search"
          data-filter
          aria-label="Filter by name"
          placeholder="Filter by name (/)"
          value={text}
          onChange={(e) => {
            exploreStore.setState({ text: e.target.value });
          }}
        />
        <select
          aria-label="Tag"
          value={tag}
          onChange={(e) => {
            exploreStore.setState({ tag: e.target.value });
          }}
        >
          <option value="">All tags</option>
          {tags.map((g) => (
            <optgroup key={g.category} label={g.category}>
              {g.tags.map((t) => (
                <option key={t.tag} value={t.tag}>
                  {t.label}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        <div role="group" aria-label="Data gaps" className="explore-gaps">
          {GAP_KINDS.map((kind) => (
            <button
              key={kind}
              type="button"
              aria-pressed={gap === kind}
              disabled={counts[kind] === 0 && gap !== kind}
              onClick={() => {
                exploreStore.setState({ gap: gap === kind ? null : kind });
              }}
            >
              {GAP_LABELS[kind]} ({counts[kind]})
            </button>
          ))}
        </div>
        <span role="status">
          {items.length} of {timeline.items.length} notes
          {timeline.undated.length > 0 && (
            <span title={timeline.undated.map((n) => n.name).join("\n")}>
              , {timeline.undated.length} without a date
            </span>
          )}
        </span>
      </div>
      <div className="explore-view">
        {items.length === 0 ? (
          <p className="explore-empty">
            No note matches.{" "}
            <button
              type="button"
              onClick={() => {
                exploreStore.setState({ text: "", tag: "", gap: null });
              }}
            >
              Clear filters
            </button>
          </p>
        ) : (
          <Suspense fallback={<p className="explore-empty">Loading...</p>}>
            <View
              timeline={timeline}
              items={items}
              active={active}
              related={related}
              onActive={setActive}
              onOpen={open}
            />
          </Suspense>
        )}
        {activeItem && (
          <ExploreCard item={activeItem} links={links} gaps={gaps} />
        )}
      </div>
    </section>
  );
}
