import { useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  hoodLayout,
  moveSelection,
  neighborhood,
  type Neighbor,
  type NoteGraph,
} from "./lib/graph";
import { noteHash } from "./lib/route";

const HEAD = 13;
const IMPORTANT = "Important: on the Anki card";

interface Props {
  guid: string;
  graph: NoteGraph;
}

const Star = () => (
  <span className="star" title={IMPORTANT}>
    ★{" "}
  </span>
);

export function Graph({ guid, graph }: Props) {
  const [selected, setSelected] = useState<string | null>(null);
  const [box, setBox] = useState({ width: 0, height: 0, scrollTop: 0 });
  const scroller = useRef<HTMLDivElement>(null);
  const hood = useMemo(() => neighborhood(graph, guid), [graph, guid]);

  useLayoutEffect(() => {
    const el = scroller.current;
    if (!el) {
      return;
    }
    const measure = () => {
      setBox({
        width: el.clientWidth,
        height: el.clientHeight,
        scrollTop: el.scrollTop,
      });
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => {
      observer.disconnect();
    };
  }, []);

  if (hood === null) {
    return null;
  }
  const { center, left, right } = hood;
  const layout = hoodLayout(left.length, right.length, box);
  const neighbors = [...left, ...right];
  const placed = [...layout.left, ...layout.right];
  const shown = neighbors.find((n) => n.guid === selected);
  const mark = (n: Neighbor) =>
    `${n.important ? " is-important" : ""}${n.guid === selected ? " is-selected" : ""}`;

  return (
    <div
      className={`graph${shown ? " has-selected" : ""}`}
      data-graph
      tabIndex={0}
      role="group"
      aria-label="Neighborhood graph"
      onKeyDown={(e) => {
        const guids = (list: Neighbor[]) => list.map((n) => n.guid);
        const next = moveSelection(
          { left: guids(left), right: guids(right) },
          selected,
          e.key,
        );
        if (next !== null) {
          e.preventDefault();
          e.stopPropagation();
          e.currentTarget
            .querySelector<HTMLElement>(`[data-guid="${CSS.escape(next)}"]`)
            ?.focus();
        }
      }}
    >
      <div
        ref={scroller}
        className="graph-scroll"
        onScroll={(e) => {
          const { scrollTop } = e.currentTarget;
          setBox((old) => ({ ...old, scrollTop }));
        }}
      >
        <div className="graph-content" style={{ height: layout.height }}>
          <svg aria-hidden="true">
            {neighbors.map((n, i) => {
              const p = placed[i];
              if (!p) {
                return null;
              }
              const { x1, y1, x2, y2 } = p.edge;
              const mid = (x1 + x2) / 2;
              const oneWay = n.from === null || n.to === null;
              const tip = x2 + (x1 > x2 ? HEAD : -HEAD);
              const [point, base] = n.from === null ? [x2, tip] : [tip, x2];
              return (
                <g key={n.guid} className={`graph-edge${mark(n)}`}>
                  <path
                    className={oneWay ? "one-way" : undefined}
                    d={`M${String(x1)} ${String(y1)} C${String(mid)} ${String(y1)} ${String(mid)} ${String(y2)} ${String(x2)} ${String(y2)}`}
                  />
                  {oneWay && (
                    <path
                      className="graph-head"
                      d={`M${String(point)} ${String(y2)} L${String(base)} ${String(y2 - HEAD / 2)} V${String(y2 + HEAD / 2)} z`}
                    />
                  )}
                </g>
              );
            })}
          </svg>
          <div
            className={`graph-center graph-${center.type}`}
            title={center.label}
            style={{
              left: layout.center.x,
              top: layout.center.y,
              width: 2 * layout.radius,
            }}
          >
            {center.picture === "" ? (
              <span aria-hidden="true">{center.label.slice(0, 1)}</span>
            ) : (
              <img
                src={`/media/${encodeURIComponent(center.picture)}`}
                alt=""
              />
            )}
          </div>
          {neighbors.map((n, i) => (
            <a
              key={n.guid}
              className={`graph-node graph-${n.type}${mark(n)}`}
              href={noteHash(n.id)}
              data-guid={n.guid}
              tabIndex={-1}
              draggable={false}
              title={n.label}
              aria-label={[
                n.label,
                n.dates,
                n.type,
                n.important ? "important" : "",
              ]
                .filter((part) => part !== "")
                .join(", ")}
              style={{
                [i < left.length ? "left" : "right"]: 0,
                top: (placed[i]?.y ?? 0) - layout.nodeHeight / 2,
                width: layout.nodeWidth,
                height: layout.nodeHeight,
              }}
              onFocus={() => {
                setSelected(n.guid);
              }}
              onPointerEnter={() => {
                setSelected(n.guid);
              }}
            >
              <span>{n.label}</span>
              {n.important && (
                <span className="star" title={IMPORTANT}>
                  ★
                </span>
              )}
            </a>
          ))}
        </div>
      </div>
      <div className="graph-selection" aria-live="polite">
        {shown ? (
          <>
            <strong>{shown.label}</strong> <small>{shown.dates}</small>
            {shown.to !== null && (
              <p>
                <span title={`${center.label} to ${shown.label}`}>→</span>{" "}
                {shown.important && <Star />}
                {shown.to || "(no description)"}
              </p>
            )}
            {shown.from !== null && (
              <p>
                <span title={`${shown.label} to ${center.label}`}>←</span>{" "}
                {shown.importantBack && <Star />}
                {shown.from || "(no description)"}
              </p>
            )}
          </>
        ) : (
          <p>
            {neighbors.length === 0
              ? "No relations yet."
              : "Point at a note to read its relation. ★ is important. A dashed line with an arrow is a one-way relation."}
          </p>
        )}
      </div>
    </div>
  );
}
