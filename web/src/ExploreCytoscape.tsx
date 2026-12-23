import { useEffect, useMemo, useRef } from "react";
import cytoscape from "cytoscape";
import { exploreStore, type ViewProps } from "./lib/explore";
import { moveSelection } from "./lib/graph";
import { cardLayout } from "./lib/timeline";

const START_ZOOM = 0.8;

function themeStyle(): cytoscape.StylesheetJson {
  const css = getComputedStyle(document.documentElement);
  const token = (name: string) => css.getPropertyValue(name).trim();
  return [
    {
      selector: "node",
      style: {
        shape: "round-rectangle",
        width: "data(w)",
        height: "data(h)",
        "background-color": token("--person"),
        "border-width": 1,
        "border-color": token("--border-strong"),
        color: token("--text"),
        label: "data(label)",
        "text-wrap": "wrap",
        "text-max-width": "180px",
        "text-valign": "center",
        "font-size": 13,
        "min-zoomed-font-size": 6,
      },
    },
    {
      selector: "node[type = 'event']",
      style: { "background-color": token("--event") },
    },
    {
      selector: "node.active",
      style: { "border-width": 3, "border-color": token("--accent") },
    },
    { selector: ".dim", style: { opacity: 0.2 } },
    {
      selector: "edge",
      style: {
        "curve-style": "straight",
        width: 2,
        "line-color": token("--text-muted"),
      },
    },
    { selector: "edge.in-anki", style: { "line-color": token("--accent") } },
    { selector: "edge.one-way", style: { "line-style": "dashed" } },
  ];
}

export default function ExploreCytoscape({
  items,
  active,
  related,
  onActive,
  onOpen,
}: ViewProps) {
  const container = useRef<HTMLDivElement>(null);
  const cy = useRef<cytoscape.Core | null>(null);
  const boxes = useMemo(() => cardLayout(items), [items]);
  const order = useMemo(() => items.map((i) => i.guid), [items]);

  useEffect(() => {
    const saved = exploreStore.getState().cytoscape;
    const instance = cytoscape({
      container: container.current,
      layout: { name: "preset" },
      minZoom: 0.05,
      maxZoom: 4,
      zoom: saved?.zoom ?? START_ZOOM,
      ...(saved ? { pan: saved.pan } : {}),
      autoungrabify: true,
      boxSelectionEnabled: false,
      style: themeStyle(),
    });
    cy.current = instance;
    instance.on("tap", "node", (e) => {
      onOpen((e.target as cytoscape.NodeSingular).id());
    });
    instance.on("mouseover", "node", (e) => {
      onActive((e.target as cytoscape.NodeSingular).id());
    });
    instance.on("mouseout", "node", () => {
      onActive(null);
    });
    const dark = window.matchMedia("(prefers-color-scheme: dark)");
    const restyle = () => {
      instance.style(themeStyle());
    };
    dark.addEventListener("change", restyle);
    return () => {
      dark.removeEventListener("change", restyle);
      if (instance.nodes().nonempty()) {
        exploreStore.setState({
          cytoscape: { pan: { ...instance.pan() }, zoom: instance.zoom() },
        });
      }
      instance.destroy();
      cy.current = null;
      onActive(null);
    };
  }, [onActive, onOpen]);

  useEffect(() => {
    const instance = cy.current;
    if (!instance) {
      return;
    }
    const first = instance.nodes().empty();
    instance.batch(() => {
      instance.elements().remove();
      instance.add(
        boxes.map(({ item, x, y, width, height }) => ({
          group: "nodes" as const,
          data: {
            id: item.guid,
            type: item.type,
            label: `${item.name}\n${item.dates}`,
            w: width,
            h: height,
          },
          position: { x: x + width / 2, y: y + height / 2 },
        })),
      );
    });
    const { cytoscape: saved, focus } = exploreStore.getState();
    if (first && !saved) {
      const start =
        focus !== null && instance.getElementById(focus).nonempty()
          ? instance.getElementById(focus)
          : instance.nodes().eq(Math.floor(boxes.length / 2));
      instance.center(start);
    }
  }, [boxes, onActive, onOpen]);

  useEffect(() => {
    const instance = cy.current;
    if (!instance) {
      return;
    }
    instance.batch(() => {
      instance.edges().remove();
      instance.nodes().removeClass("active dim");
      const node = active === null ? null : instance.getElementById(active);
      if (!node?.nonempty()) {
        return;
      }
      node.addClass("active");
      instance
        .nodes()
        .filter((n) => n.id() !== active && !related.has(n.id()))
        .addClass("dim");
      instance.add(
        [...related.values()]
          .filter((l) => instance.getElementById(l.guid).nonempty())
          .map((l) => ({
            group: "edges" as const,
            data: { source: node.id(), target: l.guid },
            classes: `${l.inAnki ? "in-anki" : ""} ${l.oneWay ? "one-way" : ""}`,
          })),
      );
    });
  }, [boxes, active, related, onActive, onOpen]);

  return (
    <div
      className="explore-canvas"
      tabIndex={0}
      role="group"
      aria-label="Time axis, Cytoscape.js"
      onKeyDown={(e) => {
        if (e.key === "Enter" && active !== null) {
          onOpen(active);
        } else {
          const next = moveSelection(order, active, e.key);
          const instance = cy.current;
          if (next === null || !instance) {
            return;
          }
          onActive(next);
          instance.center(instance.getElementById(next));
        }
        e.preventDefault();
      }}
    >
      <div ref={container} className="explore-cy" />
      <p className="sr-only" aria-live="polite">
        {items.find((i) => i.guid === active)?.name}
      </p>
    </div>
  );
}
