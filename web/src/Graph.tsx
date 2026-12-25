import { useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  hoodLayout,
  moveSelection,
  neighborhood,
  type Neighbor,
  type NoteGraph,
} from "./lib/graph";
import { noteHash } from "./lib/route";
import { Hint } from "./Hint";
import { Arrow } from "./Way";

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
  /** The note that a finger shows first; the next tap opens it. */
  const firstTap = useRef<string | null>(null);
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
  const selectedEdge = placed[neighbors.findIndex((n) => n === shown)]?.edge;

  return (
    <div
      className="graph"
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
            {placed.map((p, i) => (
              <path key={neighbors[i]?.guid} d={p.edge} />
            ))}
            {selectedEdge !== undefined && (
              <path className="is-selected" d={selectedEdge} />
            )}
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
              className={`graph-node graph-${n.type}${i < left.length ? "" : " on-right"}${n === shown ? " is-selected" : ""}`}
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
                n.to === null || n.from === null ? "one-way" : "",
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
              onPointerEnter={(e) => {
                if (e.pointerType !== "touch") {
                  setSelected(n.guid);
                }
              }}
              onPointerDown={(e) => {
                firstTap.current =
                  e.pointerType === "touch" && n !== shown ? n.guid : null;
              }}
              onClick={(e) => {
                if (firstTap.current === n.guid) {
                  e.preventDefault();
                  setSelected(n.guid);
                }
                firstTap.current = null;
              }}
            >
              <span>{n.label}</span>
              {n.important && (
                <span className="star" title={IMPORTANT}>
                  ★
                </span>
              )}
              {n.from === null && (
                <Arrow
                  title={`One-way: ${center.label} → ${n.label}`}
                  left={i < left.length}
                />
              )}
              {n.to === null && (
                <Arrow
                  title={`One-way: ${n.label} → ${center.label}`}
                  left={i >= left.length}
                />
              )}
            </a>
          ))}
        </div>
      </div>
      <div className="graph-selection" aria-live="polite">
        {shown ? (
          <>
            <a className="button touch-only" href={noteHash(shown.id)}>
              Open
            </a>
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
            {(shown.to === null || shown.from === null) && (
              <p>One-way: there is no relation back.</p>
            )}
          </>
        ) : (
          neighbors.length === 0 && <p>No relations yet.</p>
        )}
      </div>
      <Hint label="About the graph">
        <p>Point at a note or tap it to read its relation.</p>
        <p>★ is an important relation: it is on the Anki card.</p>
        <p>An arrow in a circle is a one-way relation.</p>
      </Hint>
    </div>
  );
}
