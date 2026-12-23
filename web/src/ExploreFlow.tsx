import { useEffect, useMemo, useState } from "react";
import {
  Handle,
  Position,
  ReactFlow,
  type Edge,
  type Node,
  type NodeProps,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import type { Timeline, TimelineItem } from "./lib/timeline";

interface Props {
  timeline: Timeline;
  onOpen: (id: string) => void;
  onReady: (ms: string) => void;
}

type CardNode = Node<{ item: TimelineItem }, "card">;

function Card({ data }: NodeProps<CardNode>) {
  const { item } = data;
  return (
    <div className={`card card-${item.type}`} style={{ width: item.width }}>
      <Handle type="target" position={Position.Left} isConnectable={false} />
      <strong>{item.name}</strong>
      <div>{item.dates}</div>
      <div className="card-known">{item.knownFor}</div>
      <Handle type="source" position={Position.Right} isConnectable={false} />
    </div>
  );
}

const NODE_TYPES = { card: Card };

export default function ExploreFlow({ timeline, onOpen, onReady }: Props) {
  const [start] = useState(() => performance.now());
  useEffect(() => {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        onReady((performance.now() - start).toFixed(0));
      });
    });
  }, [onReady, start]);

  const nodes = useMemo<CardNode[]>(
    () =>
      timeline.items.map((item) => ({
        id: item.guid,
        type: "card",
        position: { x: item.x, y: item.y },
        data: { item },
        width: item.width,
        height: item.height,
      })),
    [timeline],
  );
  const edges = useMemo<Edge[]>(
    () =>
      timeline.edges.map((e) => ({
        id: e.id,
        source: e.source,
        target: e.target,
        type: "straight",
        style: {
          strokeWidth: e.inAnki ? 2 : 1,
          opacity: e.inAnki ? 0.6 : 0.2,
        },
      })),
    [timeline],
  );
  const idOf = useMemo(
    () => new Map(timeline.items.map((i) => [i.guid, i.id])),
    [timeline],
  );

  return (
    <div className="explore-canvas" aria-label="Time axis, React Flow">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={NODE_TYPES}
        nodesDraggable={false}
        nodesConnectable={false}
        edgesFocusable={false}
        onlyRenderVisibleElements
        minZoom={0.05}
        fitView
        onNodeClick={(_, n) => {
          const id = idOf.get(n.id);
          if (id !== undefined) {
            onOpen(id);
          }
        }}
      />
    </div>
  );
}
