import { useMemo, useState } from "react";
import { MarkerType, ReactFlow, type Edge, type Node } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { shorten } from "./lib/editor";
import { moveSelection, neighborhood, type NoteGraph } from "./lib/graph";

interface Props {
  guid: string;
  graph: NoteGraph;
  onOpen: (id: string) => void;
}

export default function Graph({ guid, graph, onOpen }: Props) {
  const [selected, setSelected] = useState<string | null>(null);
  const hood = useMemo(() => neighborhood(graph, guid), [graph, guid]);
  if (hood === null) {
    return null;
  }

  const nodes: Node[] = [hood.center, ...hood.neighbors].map((n) => ({
    id: n.guid,
    position: { x: n.x, y: n.y },
    data: { label: `${n.label} (${n.type})` },
    className: n.guid === selected ? "graph-selected" : "",
    style: n.guid === guid ? { fontWeight: 700 } : {},
  }));
  const edges: Edge[] = hood.edges.map((e) => ({
    id: e.id,
    source: e.source,
    target: e.target,
    label: shorten(e.description, 30),
    markerEnd: { type: MarkerType.ArrowClosed },
    style: { strokeWidth: e.inAnki ? 3 : 1 },
  }));
  const idOf = new Map(
    [hood.center, ...hood.neighbors].map((n) => [n.guid, n.id]),
  );

  return (
    <div
      className="graph"
      data-graph
      tabIndex={0}
      role="group"
      aria-label="Neighborhood graph"
      onKeyDown={(e) => {
        if (e.key === "Enter" && selected !== null) {
          onOpen(idOf.get(selected) ?? "");
        } else {
          const next = moveSelection(
            hood.neighbors.map((n) => n.guid),
            selected,
            e.key,
          );
          if (next === null) {
            return;
          }
          setSelected(next);
        }
        e.preventDefault();
        e.stopPropagation();
      }}
    >
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodesDraggable={false}
        nodesConnectable={false}
        nodesFocusable={false}
        edgesFocusable={false}
        fitView
        onNodeClick={(_, n) => {
          const id = idOf.get(n.id);
          if (id !== undefined && n.id !== guid) {
            onOpen(id);
          }
        }}
      />
      <p className="graph-selection" aria-live="polite">
        {hood.neighbors.find((n) => n.guid === selected)?.label}
      </p>
    </div>
  );
}
