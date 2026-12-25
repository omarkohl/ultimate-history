import {
  memo,
  useCallback,
  useEffect,
  useEffectEvent,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type Ref,
} from "react";
import { Hint } from "./Hint";
import { Overview, showView } from "./Overview";
import {
  axisSize,
  buildLinearAxis,
  buildLogAxis,
  formatPeriod,
  hasRoom,
  marksAround,
  px,
  ticks,
  yearAt,
  type Axis,
  type Period,
} from "./lib/axis";
import { periodLabel, type NamedPeriod } from "./lib/periods";
import { setPlace, viewStore, type Scaling } from "./lib/view";
import { noteHash } from "./lib/route";
import {
  clampScale,
  clusterItems,
  density,
  fitScale,
  HISTORY_START,
  layoutScale,
  neighborItem,
  packRows,
  notesRange,
  rangeScale,
  visiblePeriods,
  type Dot,
  type Link,
  type Timeline,
  type TimelineItem,
} from "./lib/timeline";

const START_SCALE = 5;
const ROW = 26;
const HEADER = 58;
const HEADING = 30;
const DENSITY_PX = 26;
const MAX_LABEL = 230;
const ZOOM_STEP = 1.4;
const DOT_ZOOM = 6;
const DOT_NAMES = 12;
const DRAG_PX = 4;
/** Fingers nearer than this count as this far, else a small move zooms much. */
const MIN_PINCH_PX = 40;
/** Marks outside the screen are made only this far. */
const PAGE_PX = 2000;
/** The least time that a zoom to one note shows. */
const MIN_JUMP_YEARS = 150;
/** Nearer to the end of the axis than this, notes stand too close to read. */
const MIN_AGE_PX = 100;
const BADGE = 8.5;
/** The mark for questions, after the label. */
const CARDS_PX = 26;

const nameWidth = (name: string) => Math.min(name.length * 7 + 18, MAX_LABEL);
const labelWidth = (item: TimelineItem) =>
  nameWidth(item.name) + (item.cards.length > 0 ? CARDS_PX : 0);

/** CSS computes the pixels from `--k`, so a zoom does not render the items. */
function placed(from: number, to: number, top?: number): CSSProperties {
  return {
    "--u": from,
    "--du": to - from,
    ...(top === undefined ? {} : { top }),
  } as CSSProperties;
}

interface BarProps {
  item: TimelineItem;
  from: number;
  to: number;
  top: number;
  mark: "active" | "related" | null;
  tabbable: boolean;
}

const Bar = memo(function Bar({
  item,
  from,
  to,
  top,
  mark,
  tabbable,
}: BarProps) {
  return (
    <a
      className={`tl-item tl-${item.type}${mark === null ? "" : ` is-${mark}`}`}
      style={placed(from, to, top)}
      href={noteHash(item.id)}
      data-guid={item.guid}
      tabIndex={tabbable ? 0 : -1}
      draggable={false}
      aria-label={`${item.name}, ${item.dates}, ${item.type}${item.cards.length > 0 ? `, ${String(item.cards.length)} questions` : ""}`}
    >
      <span className="tl-label" style={{ maxWidth: MAX_LABEL }}>
        {item.name}
      </span>
      {item.cards.length > 0 && (
        <span
          className="tl-cards"
          title={item.cards.map((c) => c.title).join("\n")}
        >
          ?{item.cards.length}
        </span>
      )}
    </a>
  );
});

interface DotProps {
  dot: Dot;
  type: TimelineItem["type"];
  top: number;
  onZoom: (clientX: number) => void;
}

const DotMark = memo(function DotMark({ dot, type, top, onZoom }: DotProps) {
  const rest = dot.items.length - DOT_NAMES;
  return (
    <button
      type="button"
      className={`tl-dot is-${type}`}
      style={placed(dot.at, dot.at, top)}
      aria-label={`${String(dot.items.length)} ${type}s, zoom in`}
      onClick={(e) => {
        const box = e.currentTarget.getBoundingClientRect();
        onZoom(box.left + box.width / 2);
      }}
    >
      {dot.items.length}
      <span className="tl-names">
        {dot.items.slice(0, DOT_NAMES).map((i) => (
          <span key={i.guid}>{i.name}</span>
        ))}
        {rest > 0 && <em>and {rest} more: click to zoom in</em>}
      </span>
    </button>
  );
});

interface PeriodBarProps {
  period: NamedPeriod;
  axis: Axis;
  top: number;
  on: boolean;
  related: boolean;
  onPick: (period: NamedPeriod) => void;
}

const PeriodBar = memo(function PeriodBar({
  period,
  axis,
  top,
  on,
  related,
  onPick,
}: PeriodBarProps) {
  return (
    <button
      type="button"
      className={related ? "tl-named is-related" : "tl-named"}
      aria-pressed={on}
      style={placed(axis.position(period.from), axis.position(period.to), top)}
      title={[
        `${periodLabel(period)}, ${period.region}`,
        period.summary,
        "Click to show only this period",
      ]
        .filter(Boolean)
        .join("\n")}
      onClick={() => {
        onPick(period);
      }}
    >
      <span className="tl-label">{period.name}</span>
    </button>
  );
});

interface AxisProps {
  axis: Axis;
  scale: number;
  /** The scale of the density bars, which change less often. */
  packed: number;
  /** The pixels that need marks. */
  seen: [number, number];
  items: TimelineItem[];
  filtered: boolean;
  period: Period | null;
  onPeriod: (period: Period | null) => void;
}

function AxisHeader({
  axis,
  scale,
  packed,
  seen,
  items,
  filtered,
  period,
  onPeriod,
}: AxisProps) {
  const [drag, setDrag] = useState<{
    x: number;
    at: number;
    to: number;
  } | null>(null);
  const yearOfEvent = (e: React.PointerEvent) =>
    yearAt(
      axis,
      e.clientX - e.currentTarget.getBoundingClientRect().left,
      scale,
    );
  const bucketScale = axis.log ? scale : packed;
  const shown = drag
    ? marksAround(axis, bucketScale, drag.at, drag.to)
    : period;
  const buckets = useMemo(
    () => density(items, axis, bucketScale),
    [items, axis, bucketScale],
  );
  const most = Math.max(1, ...buckets.map((b) => b.count));
  return (
    <div
      className="tl-axis"
      role="group"
      aria-label="Select a period"
      title="Click a bar or drag over the years to show only that period"
      style={{ height: HEADER }}
      onPointerDown={(e) => {
        e.stopPropagation();
        if (e.button === 0) {
          e.currentTarget.setPointerCapture(e.pointerId);
          const at = yearOfEvent(e);
          setDrag({ x: e.clientX, at, to: at });
        }
      }}
      onPointerMove={(e) => {
        if (drag) {
          const moved =
            drag.to !== drag.at || Math.abs(e.clientX - drag.x) > DRAG_PX;
          setDrag({ ...drag, to: moved ? yearOfEvent(e) : drag.at });
        }
      }}
      onPointerUp={() => {
        if (drag && shown) {
          const again =
            drag.to === drag.at &&
            shown.from === period?.from &&
            shown.to === period.to;
          onPeriod(again ? null : shown);
        }
        setDrag(null);
      }}
      onPointerCancel={() => {
        setDrag(null);
      }}
    >
      {ticks(axis, scale, seen).map((t) => (
        <span key={t.year} className="tl-tick" style={placed(t.at, t.at)}>
          {t.label}
        </span>
      ))}
      {buckets.map((b) => (
        <span
          key={b.year}
          className={`tl-bucket${b.thin && !filtered ? " is-thin" : ""}`}
          style={{
            ...placed(b.start, b.end),
            height: 2 + (DENSITY_PX * b.count) / most,
          }}
          title={`${formatPeriod({ from: b.year, to: b.to })}: ${String(b.count)} notes. Click to show only these years, drag to select more.`}
        />
      ))}
      {shown && (
        <span
          className="tl-period"
          style={placed(axis.position(shown.from), axis.position(shown.to))}
        >
          <span>{formatPeriod(shown)}</span>
        </span>
      )}
    </div>
  );
}

interface EdgeProps {
  source: TimelineItem;
  axis: Axis;
  items: Map<string, TimelineItem>;
  related: Map<string, Link>;
  tops: Map<string, number>;
  scale: number;
}

function Edges({ source, axis, items, related, tops, scale }: EdgeProps) {
  const point = (i: TimelineItem) => ({
    x: px(axis.position(i.start), scale) + 6,
    y: (tops.get(i.guid) ?? 0) + ROW / 2 - 2,
  });
  const a = point(source);
  const edges = [...related.values()].flatMap((link) => {
    const item = items.get(link.guid);
    if (!item) {
      return [];
    }
    const b = point(item);
    const end = link.oneWay === null ? b.x : b.x - BADGE;
    const away = b.y === a.y ? (b.x < a.x ? 180 : 0) : b.y < a.y ? -90 : 90;
    return [{ link, x: end, y: b.y, away }];
  });
  return (
    <svg className="tl-edges" aria-hidden="true">
      {edges.map(({ link, x, y }) => {
        const mid = (a.y + y) / 2;
        return (
          <path
            key={link.guid}
            className={link.important ? "is-important" : undefined}
            d={`M${String(a.x)} ${String(a.y)} C${String(a.x)} ${String(mid)} ${String(x)} ${String(mid)} ${String(x)} ${String(y)}`}
          />
        );
      })}
      {edges.map(
        ({ link, x, y, away }) =>
          link.oneWay !== null && (
            <g
              key={link.guid}
              className="one-way"
              transform={`translate(${String(x)} ${String(y)}) rotate(${String(link.oneWay === "out" ? away : away + 180)})`}
            >
              <circle r={BADGE} />
              <path d="M-4 0H4M0.5 -3.5 4 0 0.5 3.5" />
            </g>
          ),
      )}
    </svg>
  );
}

const barOf = (el: HTMLElement, guid: string) =>
  el.querySelector<HTMLElement>(`[data-guid="${CSS.escape(guid)}"]`);

function isInside(bar: HTMLElement, view: HTMLElement): boolean {
  const [a, b] = [bar.getBoundingClientRect(), view.getBoundingClientRect()];
  return (
    a.right > b.left &&
    a.left < b.right &&
    a.top >= b.top + HEADER &&
    a.bottom <=
      b.bottom - parseFloat(getComputedStyle(view).scrollPaddingBottom)
  );
}

const guidAt = (target: EventTarget) =>
  target instanceof Element
    ? (target.closest<HTMLElement>("[data-guid]")?.dataset.guid ?? null)
    : null;

export interface TimeAxisHandle {
  /** Goes to a note, also in time that is not on the axis now. */
  show: (guid: string) => void;
}

interface Props {
  ref: Ref<TimeAxisHandle>;
  timeline: Timeline;
  oldest: number;
  now: number;
  periods: NamedPeriod[];
  scaling: Scaling;
  onScaling: (scaling: Scaling) => void;
  items: TimelineItem[];
  /** The notes that match without the period, for the density bars. */
  anyPeriod: TimelineItem[];
  selected: string | null;
  /** The selected note, else the one below the pointer. */
  active: string | null;
  related: Map<string, Link>;
  onActive: (guid: string | null) => void;
  onSelect: (guid: string | null) => void;
  onOpen: (guid: string) => void;
  period: Period | null;
  onPeriod: (period: Period | null) => void;
  /** A click on the bar of a named period. */
  onPick: (period: NamedPeriod) => void;
}

export function TimeAxis({
  ref,
  timeline,
  oldest,
  now,
  periods,
  scaling,
  onScaling,
  items,
  anyPeriod,
  selected,
  active,
  related,
  onActive,
  onSelect,
  onOpen,
  period,
  onPeriod,
  onPick,
}: Props) {
  const scroller = useRef<HTMLDivElement>(null);
  const anchor = useRef<{ year: number; x: number } | null>(null);
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const dragged = useRef(false);
  /** All time, to compute scales; the axis itself covers less when near. */
  const whole = useMemo(
    () =>
      scaling === "log"
        ? buildLogAxis(oldest, now)
        : buildLinearAxis(oldest, now, 0),
    [scaling, oldest, now],
  );
  const [saved] = useState(() => viewStore.getState().places[scaling]);
  const [scale, setScale] = useState(
    () =>
      saved?.scale ??
      (scaling === "linear"
        ? START_SCALE
        : fitScale(whole, window.innerWidth - MAX_LABEL)),
  );
  const rendered = useRef(scale);
  const [around, setAround] = useState(saved?.around ?? now);
  const [focused, setFocused] = useState(selected);

  const packedFor = layoutScale(scale);
  const axis = useMemo(
    () => (whole.log ? whole : buildLinearAxis(oldest, now, packedFor, around)),
    [whole, oldest, now, packedFor, around],
  );
  const reached = useMemo(
    () =>
      items.filter(
        (i) => (i.end ?? i.start) >= axis.from && i.start <= axis.to,
      ),
    [items, axis],
  );
  const [page, setPage] = useState(0);
  const deep = yearAt(axis, (page + 1) * PAGE_PX, scale) < HISTORY_START;
  const layout = useMemo(() => {
    const tops = new Map<string, number>();
    const rows = new Map<string, number>();
    const headings: { label: string; top: number }[] = [];
    const shownPeriods: { period: NamedPeriod; top: number }[] = [];
    const dots: { dot: Dot; type: TimelineItem["type"]; top: number }[] = [];
    const bars: TimelineItem[] = [];
    let row = 0;
    let top = HEADER;
    const eras = visiblePeriods(periods, axis, packedFor, deep).map(
      (period) => ({
        guid: period.guid,
        period,
        start: period.from,
        end: period.to,
      }),
    );
    if (eras.length > 0) {
      const packed = packRows(eras, axis, packedFor, (e) => nameWidth(e.guid));
      headings.push({ label: "Periods", top });
      for (const e of eras) {
        const r = packed.rows.get(e.guid) ?? 0;
        shownPeriods.push({ period: e.period, top: top + HEADING + r * ROW });
      }
      top += HEADING + packed.count * ROW;
    }
    for (const type of ["event", "person"] as const) {
      const group = reached.filter((i) => i.type === type);
      if (group.length === 0) {
        continue;
      }
      const crowd = clusterItems(group, axis, packedFor, selected);
      const packed = packRows(crowd.bars, axis, packedFor, labelWidth);
      bars.push(...crowd.bars);
      headings.push({
        label: `${type === "event" ? "Events" : "Persons"} (${String(group.length)})`,
        top,
      });
      for (const dot of crowd.dots) {
        dots.push({ dot, type, top: top + HEADING });
        for (const { guid } of dot.items) {
          rows.set(guid, row);
          tops.set(guid, top + HEADING);
        }
      }
      if (crowd.dots.length > 0) {
        row += 1;
        top += ROW;
      }
      for (const [guid, r] of packed.rows) {
        rows.set(guid, row + r);
        tops.set(guid, top + HEADING + r * ROW);
      }
      row += packed.count;
      top += HEADING + packed.count * ROW;
    }
    return {
      tops,
      rows,
      headings,
      dots,
      bars,
      periods: shownPeriods,
      height: top + ROW,
    };
  }, [reached, packedFor, axis, periods, selected, deep]);
  const byGuid = useMemo(() => new Map(items.map((i) => [i.guid, i])), [items]);
  const activeItem = active === null ? undefined : byGuid.get(active);
  const tabStop = layout.bars.some((i) => i.guid === focused)
    ? focused
    : layout.bars[0]?.guid;

  const overview = useRef<HTMLDivElement>(null);
  const syncView = useCallback(() => {
    const el = scroller.current;
    if (!el) {
      return;
    }
    const k = rendered.current;
    setPlace(scaling, {
      scale: k,
      around,
      left: el.scrollLeft,
      top: el.scrollTop,
    });
    setPage(Math.floor(el.scrollLeft / PAGE_PX));
    if (overview.current) {
      showView(overview.current, [oldest, now], {
        from: yearAt(axis, el.scrollLeft, k),
        to: yearAt(axis, el.scrollLeft + el.clientWidth, k),
      });
    }
  }, [around, axis, now, oldest, scaling]);

  /** A jump on the strip leaves the notes that were in view. */
  const jumped = useRef(false);

  /** Shows a year at a distance from the left, at a scale. */
  const moveTo = useCallback(
    (next: number, year: number, x: number) => {
      const el = scroller.current;
      if (!el) {
        return;
      }
      const wanted = clampScale(whole, next, fitScale(whole, el.clientWidth));
      const reach = whole.log
        ? whole
        : buildLinearAxis(oldest, now, layoutScale(wanted), around);
      const inside = hasRoom(
        reach,
        [oldest, now],
        year,
        el.clientWidth / wanted,
      );
      if (!whole.log && !inside) {
        anchor.current = { year, x };
        setAround(Math.round(year));
        setScale(wanted);
      } else if (wanted === rendered.current) {
        el.scrollLeft = px(axis.position(year), wanted) - x;
        jumped.current = false;
      } else {
        anchor.current = { year, x };
        setScale(wanted);
      }
    },
    [around, axis, now, oldest, whole],
  );

  const goTo = (year: number, next = rendered.current) => {
    moveTo(next, year, (scroller.current?.clientWidth ?? 0) / 2);
  };

  const yearsAgo = (item: TimelineItem) =>
    Math.max(now - item.start, MIN_JUMP_YEARS);
  const isCrowded = (item: TimelineItem) =>
    yearsAgo(item) * rendered.current < MIN_AGE_PX;
  const isTooFar = (item: TimelineItem) =>
    !whole.log &&
    (item.start < axis.from || item.start > axis.to || isCrowded(item));

  /** Goes to a note; the zoom changes only where notes stand too close to read. */
  const goToNote = (item: TimelineItem) => {
    const width = scroller.current?.clientWidth ?? 0;
    goTo(item.start, isCrowded(item) ? width / yearsAgo(item) : undefined);
  };

  /** Goes to a period; the zoom changes only where its bar has no useful width. */
  const goToPeriod = (p: NamedPeriod) => {
    const el = scroller.current;
    if (!el) {
      return;
    }
    el.scrollTop = 0;
    jumped.current = true;
    if (visiblePeriods([p], whole, rendered.current).length > 0) {
      goTo((p.from + p.to) / 2);
    } else {
      const width = el.clientWidth;
      moveTo(rangeScale(whole, p, width), p.from, width * 0.05);
    }
  };

  const pickPeriod = (picked: NamedPeriod) => {
    jumped.current = true;
    onPick(picked);
  };

  const fitAll = () => {
    const width = scroller.current?.clientWidth ?? 0;
    const range = period ?? (whole.log ? null : notesRange(items));
    if (range) {
      moveTo(rangeScale(whole, range, width), range.from, width * 0.05);
    } else {
      moveTo(0, oldest, 0);
    }
  };

  const zoom = useCallback(
    (factor: number, clientX?: number) => {
      const el = scroller.current;
      if (el) {
        const x =
          clientX === undefined
            ? el.clientWidth / 2
            : clientX - el.getBoundingClientRect().left;
        const k = rendered.current;
        moveTo(k * factor, yearAt(axis, el.scrollLeft + x, k), x);
      }
    },
    [axis, moveTo],
  );

  const zoomDot = useCallback(
    (clientX: number) => {
      zoom(DOT_ZOOM, clientX);
    },
    [zoom],
  );

  useLayoutEffect(() => {
    const el = scroller.current;
    rendered.current = scale;
    if (el && anchor.current) {
      const { year, x } = anchor.current;
      el.scrollLeft = px(axis.position(year), scale) - x;
      anchor.current = null;
    }
    syncView();
  }, [scale, axis, syncView]);

  const tops = useRef(layout.tops);
  useLayoutEffect(() => {
    const el = scroller.current;
    const before = tops.current;
    tops.current = layout.tops;
    if (!el || before === layout.tops) {
      return;
    }
    if (jumped.current) {
      jumped.current = false;
      el.scrollTop = 0;
      return;
    }
    const middle = el.scrollTop + el.clientHeight / 2;
    const distance = (guid: string) =>
      Math.abs((before.get(guid) ?? Infinity) - middle);
    const inTime = (guid: string) => {
      const item = byGuid.get(guid);
      const k = rendered.current;
      return (
        item !== undefined &&
        px(axis.position(item.end ?? item.start), k) + labelWidth(item) >
          el.scrollLeft &&
        px(axis.position(item.start), k) < el.scrollLeft + el.clientWidth
      );
    };
    const kept =
      active !== null && distance(active) < el.clientHeight / 2
        ? active
        : [...layout.tops.keys()]
            .filter(inTime)
            .reduce<string | null>(
              (best, guid) =>
                best === null || distance(guid) < distance(best) ? guid : best,
              null,
            );
    const from = before.get(kept ?? "");
    const to = layout.tops.get(kept ?? "");
    if (from !== undefined && to !== undefined) {
      el.scrollTop += to - from;
    }
  }, [layout, active, byGuid, axis]);

  const bringBack = useEffectEvent(() => {
    const el = scroller.current;
    const first = items[0];
    if (!el || !first) {
      return;
    }
    const k = rendered.current;
    const inView = (i: TimelineItem) => {
      const top = (layout.tops.get(i.guid) ?? -Infinity) - el.scrollTop;
      return (
        px(axis.position(i.end ?? i.start), k) + labelWidth(i) >
          el.scrollLeft &&
        px(axis.position(i.start), k) < el.scrollLeft + el.clientWidth &&
        top > HEADER - ROW &&
        top < el.clientHeight
      );
    };
    if (items.some(inView)) {
      return;
    }
    if (isTooFar(first)) {
      goToNote(first);
    } else {
      el.scrollLeft = px(axis.position(first.start), k) - el.clientWidth / 4;
    }
    el.scrollTop = (layout.tops.get(first.guid) ?? 0) - el.clientHeight / 3;
  });
  const isPeriodVisible = useEffectEvent((p: Period) => {
    const el = scroller.current;
    const k = rendered.current;
    const [left, right] = [p.from, p.to].map((y) => px(axis.position(y), k));
    return (
      el !== null &&
      left !== undefined &&
      right !== undefined &&
      right - left >= MIN_AGE_PX / 10 &&
      right > el.scrollLeft &&
      left < el.scrollLeft + el.clientWidth
    );
  });
  const fitPeriod = useEffectEvent(fitAll);
  const shownPeriod = useRef(period);
  const shownItems = useRef(items);
  useLayoutEffect(() => {
    const newPeriod = shownPeriod.current !== period;
    const newItems = shownItems.current !== items;
    shownPeriod.current = period;
    shownItems.current = items;
    if (newPeriod && period && !isPeriodVisible(period)) {
      fitPeriod();
    } else if (newItems) {
      bringBack();
    }
  }, [items, period]);

  const opened = useRef(false);
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el || opened.current) {
      return;
    }
    opened.current = true;
    const middle = items[Math.floor(items.length / 2)];
    el.scrollLeft =
      saved?.left ??
      (middle
        ? px(axis.position(middle.start), scale) - el.clientWidth / 2
        : 0);
    el.scrollTop = saved?.top ?? 0;
    const target = selected === null ? null : barOf(el, selected);
    if (!document.activeElement?.matches("input, select")) {
      (target ?? el).focus({ preventScroll: true });
    }
    syncView();
  }, [axis, items, saved, scale, selected, syncView]);

  const refocus = useRef(false);
  /** The note to show after the axis has moved to its time. */
  const wanted = useRef<string | null>(null);
  const center = (guid: string) => {
    const bar = scroller.current && barOf(scroller.current, guid);
    bar?.scrollIntoView({ block: "center", inline: "center" });
    bar?.focus({ preventScroll: true });
    return bar !== null;
  };
  useImperativeHandle(ref, () => ({
    show: (guid) => {
      const item = byGuid.get(guid);
      const era = periods.find((p) => p.guid === guid);
      if (era) {
        goToPeriod(era);
      } else if (item && isTooFar(item)) {
        wanted.current = guid;
        goToNote(item);
      } else if (!center(guid)) {
        onSelect(guid);
      }
    },
  }));
  useLayoutEffect(() => {
    if (wanted.current !== null) {
      center(wanted.current);
      wanted.current = null;
    }
  }, [layout]);
  const reveal = useEffectEvent((guid: string) => {
    const era = periods.find((p) => p.guid === guid);
    if (era) {
      if (!isPeriodVisible(era)) {
        goToPeriod(era);
      }
      return;
    }
    const place = byGuid.has(guid)
      ? guid
      : [...related.keys()].find((g) => byGuid.has(g));
    const el = scroller.current;
    const item = byGuid.get(place ?? "");
    if (item && isTooFar(item)) {
      wanted.current = item.guid;
      goToNote(item);
      return;
    }
    const target = el && item ? barOf(el, item.guid) : null;
    if (el && target && !isInside(target, el)) {
      target.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
    if (refocus.current) {
      target?.focus({ preventScroll: true });
      refocus.current = false;
    }
  });
  useLayoutEffect(() => {
    if (selected !== null) {
      reveal(selected);
    }
  }, [selected]);

  useEffect(() => {
    const el = scroller.current;
    const onWheel = (e: WheelEvent) => {
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const factor = Math.exp(-Math.max(-60, Math.min(60, e.deltaY)) / 200);
        zoom(factor, e.clientX);
      }
    };
    el?.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      el?.removeEventListener("wheel", onWheel);
    };
  }, [zoom]);

  const pinch = useRef<{ gap: number; scale: number; year: number } | null>(
    null,
  );
  const onPinch = useEffectEvent((e: TouchEvent) => {
    const el = scroller.current;
    const [a, b] = e.touches;
    if (!el || !a || !b) {
      return;
    }
    if (e.cancelable) {
      e.preventDefault();
    }
    const gap = Math.max(
      Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
      MIN_PINCH_PX,
    );
    const x = (a.clientX + b.clientX) / 2 - el.getBoundingClientRect().left;
    const k = rendered.current;
    pinch.current ??= {
      gap,
      scale: k,
      year: yearAt(axis, el.scrollLeft + x, k),
    };
    const { scale: before, gap: first, year } = pinch.current;
    moveTo((before * gap) / first, year, x);
  });
  useEffect(() => {
    const el = scroller.current;
    const move = (e: TouchEvent) => {
      onPinch(e);
    };
    const change = (e: TouchEvent) => {
      pinch.current = null;
      el?.removeEventListener("touchmove", move);
      if (e.touches.length === 2) {
        el?.addEventListener("touchmove", move, { passive: false });
        onPinch(e);
      }
    };
    const kinds = ["touchstart", "touchend", "touchcancel"] as const;
    for (const kind of kinds) {
      el?.addEventListener(kind, change, { passive: false });
    }
    return () => {
      el?.removeEventListener("touchmove", move);
      for (const kind of kinds) {
        el?.removeEventListener(kind, change);
      }
    };
  }, []);

  const onKeyDown = (e: React.KeyboardEvent) => {
    const button = (e.target as Element).closest("button") !== null;
    if (e.ctrlKey || e.metaKey || e.altKey || (button && e.key === "Enter")) {
      return;
    }
    if (e.key === "+" || e.key === "=") {
      zoom(ZOOM_STEP);
    } else if (e.key === "-") {
      zoom(1 / ZOOM_STEP);
    } else if (e.key === "0") {
      fitAll();
    } else if (e.key === "l") {
      onScaling(scaling === "log" ? "linear" : "log");
    } else {
      const guid = neighborItem(items, layout.rows, focused, e.key);
      if (guid === null) {
        return;
      }
      const el = scroller.current && barOf(scroller.current, guid);
      el?.focus({ preventScroll: true });
      el?.scrollIntoView({ block: "nearest", inline: "nearest" });
      refocus.current = el === null;
      onSelect(guid);
    }
    e.preventDefault();
  };

  return (
    <>
      {!whole.log && (
        <Overview
          oldest={oldest}
          now={now}
          items={timeline.items}
          view={overview}
          onGo={(year) => {
            jumped.current = true;
            goTo(year);
          }}
        />
      )}
      <div
        ref={scroller}
        className={`tl${activeItem ? " has-active" : ""}`}
        role="group"
        aria-label="Time axis"
        tabIndex={-1}
        onScroll={(e) => {
          syncView();
          const el = e.currentTarget;
          const middle = el.scrollLeft + el.clientWidth / 2;
          const year = yearAt(axis, middle, rendered.current);
          const years = el.clientWidth / rendered.current;
          if (!whole.log && !hasRoom(axis, [oldest, now], year, years)) {
            goTo(year);
          }
        }}
        onKeyDown={onKeyDown}
        onFocus={(e) => {
          const guid = guidAt(e.target);
          if (guid !== null) {
            setFocused(guid);
            onActive(guid);
          }
        }}
        onPointerOver={(e) => {
          if (!drag.current?.moved && e.pointerType !== "touch") {
            onActive(guidAt(e.target));
          }
        }}
        onPointerLeave={() => {
          onActive(null);
        }}
        onPointerDown={(e) => {
          dragged.current = false;
          if (e.pointerType === "mouse" && e.button === 0) {
            drag.current = { x: e.clientX, y: e.clientY, moved: false };
          }
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          const el = scroller.current;
          if (!d || !el) {
            return;
          }
          const dx = e.clientX - d.x;
          const dy = e.clientY - d.y;
          if (d.moved || Math.hypot(dx, dy) > DRAG_PX) {
            if (!d.moved) {
              el.setPointerCapture(e.pointerId);
            }
            el.scrollLeft -= dx;
            el.scrollTop -= dy;
            drag.current = { x: e.clientX, y: e.clientY, moved: true };
          }
        }}
        onPointerUp={() => {
          dragged.current = drag.current?.moved === true;
          drag.current = null;
        }}
        onClickCapture={(e) => {
          if (dragged.current) {
            dragged.current = false;
            e.preventDefault();
            e.stopPropagation();
          }
        }}
        onClick={(e) => {
          const guid = guidAt(e.target);
          if (e.ctrlKey || e.metaKey || e.shiftKey || e.defaultPrevented) {
            return;
          }
          if (guid !== null) {
            e.preventDefault();
            const byKeyboard = e.detail === 0;
            (byKeyboard ? onOpen : onSelect)(guid);
          } else if (!(e.target as Element).closest(".tl-axis, button")) {
            onSelect(null);
          }
        }}
        onDoubleClick={(e) => {
          const guid = guidAt(e.target);
          if (guid !== null) {
            onOpen(guid);
          }
        }}
      >
        <div
          className="tl-content"
          style={
            {
              "--k": scale,
              width: axisSize(axis, scale) + MAX_LABEL,
              height: layout.height,
            } as CSSProperties
          }
        >
          <AxisHeader
            axis={axis}
            scale={scale}
            packed={packedFor}
            seen={[(page - 1) * PAGE_PX, (page + 4) * PAGE_PX]}
            items={anyPeriod}
            filtered={anyPeriod.length < timeline.items.length}
            period={period}
            onPeriod={onPeriod}
          />
          {period && (
            <span
              className="tl-band"
              style={placed(
                axis.position(period.from),
                axis.position(period.to),
              )}
            />
          )}
          {layout.headings.map((h) => (
            <h3 key={h.label} className="tl-heading" style={{ top: h.top }}>
              <span>{h.label}</span>
            </h3>
          ))}
          {activeItem && (
            <Edges
              source={activeItem}
              axis={axis}
              items={byGuid}
              related={related}
              tops={layout.tops}
              scale={scale}
            />
          )}
          {layout.periods.map(({ period: p, top }) => (
            <PeriodBar
              key={p.guid}
              period={p}
              axis={axis}
              top={top}
              on={p.name === period?.name}
              related={related.has(p.guid)}
              onPick={pickPeriod}
            />
          ))}
          {layout.dots.map(({ dot, type, top }) => (
            <DotMark
              key={dot.items[0]?.guid}
              dot={dot}
              type={type}
              top={top}
              onZoom={zoomDot}
            />
          ))}
          {layout.bars.map((i) => (
            <Bar
              key={i.guid}
              item={i}
              from={axis.position(i.start)}
              to={axis.position(i.end ?? i.start)}
              top={layout.tops.get(i.guid) ?? 0}
              mark={
                i.guid === active
                  ? "active"
                  : related.has(i.guid)
                    ? "related"
                    : null
              }
              tabbable={i.guid === tabStop}
            />
          ))}
        </div>
      </div>
      <div className="timeline-zoom" role="group" aria-label="Zoom">
        <button
          type="button"
          aria-pressed={scaling === "log"}
          title="All time since the formation of the Earth: each power of ten of years ago gets the same width. Lengths cannot be compared by eye. (l)"
          onClick={() => {
            onScaling(scaling === "log" ? "linear" : "log");
          }}
        >
          Log scale
        </button>
        <button
          type="button"
          aria-label="Zoom out"
          title="Zoom out (-)"
          onClick={() => {
            zoom(1 / ZOOM_STEP);
          }}
        >
          −
        </button>
        <button
          type="button"
          title={
            period
              ? `Fit ${formatPeriod(period)} to the window (0)`
              : whole.log
                ? "Show all time (0)"
                : "Show the recorded history of these notes (0)"
          }
          onClick={fitAll}
        >
          Fit
        </button>
        <button
          type="button"
          aria-label="Zoom in"
          title="Zoom in (+, Ctrl+wheel)"
          onClick={() => {
            zoom(ZOOM_STEP);
          }}
        >
          +
        </button>
        <Hint label="About the timeline">
          <p>
            The strip at the top shows all time. Click or drag in it to move the
            timeline.
          </p>
          <p>
            Click a year in the bar below the strip, or drag over several, to
            see only that period.
          </p>
          <p>Ctrl and the mouse wheel, or two fingers, change the zoom.</p>
          <p>?2 on a note: there are 2 questions about it.</p>
        </Hint>
      </div>
    </>
  );
}
