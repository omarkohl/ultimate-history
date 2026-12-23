import { useEffect, useMemo, useRef, useState } from "react";
import cytoscape from "cytoscape";
import { moveSelection } from "./lib/graph";
import type { Timeline } from "./lib/timeline";

interface Props {
  timeline: Timeline;
  onOpen: (id: string) => void;
  onReady: (ms: string) => void;
}

const COLORS = { person: "#cfe3ff", event: "#ffe3c2" } as const;

export default function ExploreCytoscape({ timeline, onOpen, onReady }: Props) {
  const container = useRef<HTMLDivElement>(null);
  const cy = useRef<cytoscape.Core | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const byGuid = useMemo(
    () => new Map(timeline.items.map((i) => [i.guid, i])),
    [timeline],
  );
  const order = useMemo(() => timeline.items.map((i) => i.guid), [timeline]);

  useEffect(() => {
    const start = performance.now();
    const instance = cytoscape({
      container: container.current,
      elements: [
        ...timeline.items.map((i) => ({
          group: "nodes" as const,
          data: {
            id: i.guid,
            label: `${i.name}\n${i.dates}`,
            w: i.width,
            h: i.height,
            color: COLORS[i.type === "event" ? "event" : "person"],
          },
          position: { x: i.x + i.width / 2, y: i.y + i.height / 2 },
        })),
        ...timeline.edges.map((e) => ({
          group: "edges" as const,
          data: {
            id: e.id,
            source: e.source,
            target: e.target,
            inAnki: e.inAnki,
          },
        })),
      ],
      layout: { name: "preset" },
      minZoom: 0.05,
      style: [
        {
          selector: "node",
          style: {
            shape: "round-rectangle",
            width: "data(w)",
            height: "data(h)",
            "background-color": "data(color)",
            "border-width": 1,
            "border-color": "#888",
            label: "data(label)",
            "text-wrap": "wrap",
            "text-valign": "center",
            "font-size": 12,
          },
        },
        {
          selector: "node:selected",
          style: { "border-width": 3, "border-color": "#36c" },
        },
        {
          selector: "edge",
          style: {
            "curve-style": "haystack",
            width: 1,
            opacity: 0.2,
            "line-color": "#555",
          },
        },
        { selector: "edge[?inAnki]", style: { width: 2, opacity: 0.6 } },
      ],
    });
    cy.current = instance;
    instance.nodes().forEach((node) => {
      node.on("tap", () => {
        const item = byGuid.get(node.id());
        if (item) {
          onOpen(item.id);
        }
      });
    });
    instance.fit(undefined, 20);
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        onReady((performance.now() - start).toFixed(0));
      });
    });
    return () => {
      instance.destroy();
      cy.current = null;
    };
  }, [timeline, byGuid, onOpen, onReady]);

  return (
    <div
      className="explore-canvas"
      tabIndex={0}
      role="group"
      aria-label="Time axis, Cytoscape.js"
      onKeyDown={(e) => {
        const item = selected === null ? null : byGuid.get(selected);
        if (e.key === "Enter" && item) {
          onOpen(item.id);
        } else {
          const next = moveSelection(order, selected, e.key);
          if (next === null) {
            return;
          }
          setSelected(next);
          cy.current?.$(":selected").unselect();
          const node = cy.current?.getElementById(next);
          node?.select();
          if (node) {
            cy.current?.center(node);
          }
        }
        e.preventDefault();
      }}
    >
      <div ref={container} className="explore-cy" />
      <p className="graph-selection" aria-live="polite">
        {selected === null ? "" : byGuid.get(selected)?.name}
      </p>
    </div>
  );
}
