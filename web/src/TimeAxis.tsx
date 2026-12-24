import {
  memo,
  useCallback,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import {
  anchorAt,
  axisSize,
  emptyPeriods,
  formatPeriod,
  marksAround,
  px,
  ticks,
  yearAt,
  type Axis,
  type Period,
  type Pos,
} from "./lib/axis";
import { periodLabel, type NamedPeriod } from "./lib/periods";
import { setPlace, viewStore, type Scaling } from "./lib/view";
import { noteHash } from "./lib/route";
import {
  clampScale,
  clusterItems,
  density,
  fitScale,
  layoutScale,
  neighborItem,
  packRows,
  periodScale,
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
const BADGE = 8.5;
/** The mark for questions, after the label. */
const CARDS_PX = 26;

const nameWidth = (name: string) => Math.min(name.length * 7 + 18, MAX_LABEL);
const labelWidth = (item: TimelineItem) =>
  nameWidth(item.name) + (item.cards.length > 0 ? CARDS_PX : 0);

/** CSS computes the pixels from `--k`, so a zoom does not render the items. */
function placed(from: Pos, to: Pos, top?: number): CSSProperties {
  return {
    "--u": from.u,
    "--c": from.c,
    "--du": to.u - from.u,
    "--dc": to.c - from.c,
    ...(top === undefined ? {} : { top }),
  } as CSSProperties;
}

interface BarProps {
  item: TimelineItem;
  top: number;
  mark: "active" | "related" | null;
  tabbable: boolean;
}

const Bar = memo(function Bar({ item, top, mark, tabbable }: BarProps) {
  return (
    <a
      className={`tl-item tl-${item.type}${mark === null ? "" : ` is-${mark}`}`}
      style={placed(item.from, item.to, top)}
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
  onPeriod: (period: Period | null) => void;
}

const PeriodBar = memo(function PeriodBar({
  period,
  axis,
  top,
  on,
  onPeriod,
}: PeriodBarProps) {
  return (
    <button
      type="button"
      className="tl-named"
      aria-pressed={on}
      style={placed(axis.position(period.from), axis.position(period.to), top)}
      title={[
        `${periodLabel(period)}, ${period.region}`,
        period.description,
        "Click to show only this period",
      ]
        .filter(Boolean)
        .join("\n")}
      onClick={() => {
        onPeriod(on ? null : period);
      }}
    >
      <span className="tl-label">{period.name}</span>
    </button>
  );
});

interface AxisProps {
  axis: Axis;
  scale: number;
  items: TimelineItem[];
  filtered: boolean;
  period: Period | null;
  onPeriod: (period: Period | null) => void;
}

function AxisHeader({
  axis,
  scale,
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
  const shown = drag ? marksAround(axis, scale, drag.at, drag.to) : period;
  const bucketScale = axis.now === null ? 1 : scale;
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
      {ticks(axis, scale).map((t) => (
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

const Periods = memo(function Periods({ axis }: { axis: Axis }) {
  return emptyPeriods(axis).map((p) => (
    <span
      key={p.from}
      className="tl-empty"
      style={placed(p.start, p.end)}
      title={`No notes between ${axisLabel(p.from)} and ${axisLabel(p.to)}`}
    >
      <span>no notes</span>
    </span>
  ));
});

const axisLabel = (place: number) => {
  const year = Math.floor(place);
  return year < 0 ? `${(-year).toLocaleString("en-US")} BCE` : String(year);
};

interface EdgeProps {
  source: TimelineItem;
  items: Map<string, TimelineItem>;
  related: Map<string, Link>;
  tops: Map<string, number>;
  scale: number;
}

function Edges({ source, items, related, tops, scale }: EdgeProps) {
  const point = (i: TimelineItem) => ({
    x: px(i.from, scale) + 6,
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
    a.bottom <= b.bottom
  );
}

const guidAt = (target: EventTarget) =>
  target instanceof Element
    ? (target.closest<HTMLElement>("[data-guid]")?.dataset.guid ?? null)
    : null;

interface Props {
  timeline: Timeline;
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
}

export function TimeAxis({
  timeline,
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
}: Props) {
  const { axis } = timeline;
  const scroller = useRef<HTMLDivElement>(null);
  const anchor = useRef<{ at: Pos; x: number } | null>(null);
  const drag = useRef<{ x: number; y: number; moved: boolean } | null>(null);
  const dragged = useRef(false);
  const [scale, setScale] = useState(
    () =>
      viewStore.getState().places[scaling]?.scale ??
      (scaling === "linear"
        ? START_SCALE
        : fitScale(axis, window.innerWidth - MAX_LABEL)),
  );
  const rendered = useRef(scale);
  const [focused, setFocused] = useState(selected);

  const packedFor = layoutScale(scale);
  const kept = axis.now === null ? null : selected;
  const layout = useMemo(() => {
    const tops = new Map<string, number>();
    const rows = new Map<string, number>();
    const headings: { label: string; top: number }[] = [];
    const shownPeriods: { period: NamedPeriod; top: number }[] = [];
    const dots: { dot: Dot; type: TimelineItem["type"]; top: number }[] = [];
    const bars: TimelineItem[] = [];
    let row = 0;
    let top = HEADER;
    const eras = visiblePeriods(periods, axis, packedFor).map((period) => ({
      guid: period.name,
      period,
      from: axis.position(period.from),
      to: axis.position(period.to),
    }));
    if (eras.length > 0) {
      const packed = packRows(eras, packedFor, (e) => nameWidth(e.guid));
      headings.push({ label: "Periods", top });
      for (const e of eras) {
        const r = packed.rows.get(e.guid) ?? 0;
        shownPeriods.push({ period: e.period, top: top + HEADING + r * ROW });
      }
      top += HEADING + packed.count * ROW;
    }
    for (const type of ["event", "person"] as const) {
      const group = items.filter((i) => i.type === type);
      if (group.length === 0) {
        continue;
      }
      const crowd = clusterItems(group, axis, packedFor, kept);
      const packed = packRows(crowd.bars, packedFor, labelWidth);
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
  }, [items, packedFor, axis, periods, kept]);
  const byGuid = useMemo(() => new Map(items.map((i) => [i.guid, i])), [items]);
  const activeItem = active === null ? undefined : byGuid.get(active);
  const tabStop = layout.bars.some((i) => i.guid === focused)
    ? focused
    : layout.bars[0]?.guid;

  const fitAll = () => {
    const el = scroller.current;
    if (el && period) {
      const next = periodScale(axis, period, el.clientWidth);
      const at = axis.position(period.from);
      anchor.current = { at, x: el.clientWidth * 0.05 };
      if (next === scale) {
        el.scrollLeft = px(at, scale) - anchor.current.x;
      }
      setScale(next);
    } else if (el) {
      anchor.current = { at: { u: 0, c: 0 }, x: 0 };
      setScale(fitScale(axis, el.clientWidth));
    }
  };

  const zoom = useCallback(
    (factor: number, clientX?: number) => {
      const el = scroller.current;
      if (!el) {
        return;
      }
      const x =
        clientX === undefined
          ? el.clientWidth / 2
          : clientX - el.getBoundingClientRect().left;
      const fit = fitScale(axis, el.clientWidth);
      anchor.current = {
        at: anchorAt(axis, el.scrollLeft + x, rendered.current),
        x,
      };
      setScale((s) => clampScale(axis, s * factor, fit));
    },
    [axis],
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
      el.scrollLeft = px(anchor.current.at, scale) - anchor.current.x;
      anchor.current = null;
    }
  }, [scale]);

  const tops = useRef(layout.tops);
  useLayoutEffect(() => {
    const el = scroller.current;
    const before = tops.current;
    tops.current = layout.tops;
    if (!el || before === layout.tops) {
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
        px(item.to, k) + labelWidth(item) > el.scrollLeft &&
        px(item.from, k) < el.scrollLeft + el.clientWidth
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
  }, [layout, active, byGuid]);

  const shownItems = useRef(items);
  useLayoutEffect(() => {
    const el = scroller.current;
    const first = items[0];
    if (!el || !first || shownItems.current === items) {
      return;
    }
    shownItems.current = items;
    const k = rendered.current;
    const inView = (i: TimelineItem) => {
      const top = (layout.tops.get(i.guid) ?? 0) - el.scrollTop;
      return (
        px(i.to, k) + labelWidth(i) > el.scrollLeft &&
        px(i.from, k) < el.scrollLeft + el.clientWidth &&
        top > HEADER - ROW &&
        top < el.clientHeight
      );
    };
    if (!items.some(inView)) {
      el.scrollLeft = px(first.from, k) - el.clientWidth / 4;
      el.scrollTop = (layout.tops.get(first.guid) ?? 0) - el.clientHeight / 3;
    }
  }, [items, layout]);

  const remember = () => {
    const el = scroller.current;
    if (el) {
      setPlace(scaling, {
        scale: rendered.current,
        left: el.scrollLeft,
        top: el.scrollTop,
      });
    }
  };

  const opened = useRef(false);
  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el || opened.current) {
      return;
    }
    opened.current = true;
    const saved = viewStore.getState().places[scaling];
    const middle = items[Math.floor(items.length / 2)];
    el.scrollLeft =
      saved?.left ?? (middle ? px(middle.from, scale) - el.clientWidth / 2 : 0);
    el.scrollTop = saved?.top ?? 0;
    const target = selected === null ? null : barOf(el, selected);
    if (!document.activeElement?.matches("input, select")) {
      (target ?? el).focus({ preventScroll: true });
    }
  }, [items, scale, scaling, selected]);

  const refocus = useRef(false);
  const reveal = useEffectEvent((guid: string) => {
    const place = byGuid.has(guid)
      ? guid
      : [...related.keys()].find((g) => byGuid.has(g));
    const el = scroller.current;
    const target = el && place !== undefined ? barOf(el, place) : null;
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
      <div
        ref={scroller}
        className={`tl${activeItem ? " has-active" : ""}`}
        role="group"
        aria-label="Time axis"
        tabIndex={-1}
        onScroll={remember}
        onKeyDown={onKeyDown}
        onFocus={(e) => {
          const guid = guidAt(e.target);
          if (guid !== null) {
            setFocused(guid);
            onActive(guid);
          }
        }}
        onPointerOver={(e) => {
          if (!drag.current?.moved) {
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
          <Periods axis={axis} />
          {layout.headings.map((h) => (
            <h3 key={h.label} className="tl-heading" style={{ top: h.top }}>
              <span>{h.label}</span>
            </h3>
          ))}
          {activeItem && (
            <Edges
              source={activeItem}
              items={byGuid}
              related={related}
              tops={layout.tops}
              scale={scale}
            />
          )}
          {layout.periods.map(({ period: p, top }) => (
            <PeriodBar
              key={p.name}
              period={p}
              axis={axis}
              top={top}
              on={p.name === period?.name}
              onPeriod={onPeriod}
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
              : "Show all years (0)"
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
      </div>
    </>
  );
}
