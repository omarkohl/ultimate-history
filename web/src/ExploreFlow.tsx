import { memo, useEffect, useMemo, useState } from "react";
import {
  Controls,
  Handle,
  Position,
  ReactFlow,
  useStore,
  type Edge,
  type Node,
  type NodeProps,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { exploreStore, type ViewProps } from "./lib/explore";
import { cardLayout, type TimelineItem } from "./lib/timeline";

const DETAIL_ZOOM = 0.55;
const START_ZOOM = 0.8;

type CardNode = Node<{ item: TimelineItem }, "card">;

const Card = memo(function Card({ data }: NodeProps<CardNode>) {
  const { item } = data;
  const detailed = useStore((s) => s.transform[2] > DETAIL_ZOOM);
  return (
    <div className={`card card-${item.type}${detailed ? "" : " card-far"}`}>
      <Handle type="target" position={Position.Left} isConnectable={false} />
      <strong>{item.name}</strong>
      {detailed && (
        <>
          <div>{item.dates}</div>
          <div className="card-known">{item.text}</div>
        </>
      )}
      <Handle type="source" position={Position.Right} isConnectable={false} />
    </div>
  );
});

const NODE_TYPES = { card: Card };

export default function ExploreFlow({
  items,
  active,
  related,
  onActive,
  onOpen,
}: ViewProps) {
  const boxes = useMemo(() => cardLayout(items), [items]);
  const base = useMemo<CardNode[]>(
    () =>
      boxes.map(({ item, x, y, width, height }) => ({
        id: item.guid,
        type: "card",
        position: { x, y },
        data: { item },
        width,
        height,
        ariaLabel: `${item.name}, ${item.dates}, ${item.type}`,
      })),
    [boxes],
  );
  const shown = active !== null && base.some((n) => n.id === active);
  const nodes = useMemo(
    () =>
      shown
        ? base.map((n) =>
            n.id === active || related.has(n.id)
              ? n
              : { ...n, className: "is-dim" },
          )
        : base,
    [base, shown, active, related],
  );
  const edges = useMemo<Edge[]>(() => {
    const visible = new Set(base.map((n) => n.id));
    return shown
      ? [...related.values()]
          .filter((l) => visible.has(l.guid))
          .map((l) => ({
            id: l.guid,
            source: active,
            target: l.guid,
            className: `${l.inAnki ? "in-anki" : ""} ${l.oneWay ? "one-way" : ""}`,
          }))
      : [];
  }, [base, shown, active, related]);

  const [start] = useState(() => {
    const { flow, focus } = exploreStore.getState();
    const box =
      boxes.find((b) => b.item.guid === focus) ??
      boxes[Math.floor(boxes.length / 2)];
    return (
      flow ?? {
        x: window.innerWidth / 2 - (box?.x ?? 0) * START_ZOOM,
        y: window.innerHeight / 3 - (box?.y ?? 0) * START_ZOOM,
        zoom: START_ZOOM,
      }
    );
  });
  useEffect(
    () => () => {
      onActive(null);
    },
    [onActive],
  );

  return (
    <div
      className="explore-canvas"
      role="group"
      aria-label="Time axis, React Flow"
      onKeyDownCapture={(e) => {
        const node =
          e.target instanceof Element
            ? e.target.closest<HTMLElement>(".react-flow__node")
            : null;
        if (e.key === "Enter" && node?.dataset.id !== undefined) {
          e.stopPropagation();
          onOpen(node.dataset.id);
        }
      }}
    >
      <ReactFlow
        nodes={nodes}
        edges={edges}
        nodeTypes={NODE_TYPES}
        nodesDraggable={false}
        nodesConnectable={false}
        edgesFocusable={false}
        onlyRenderVisibleElements
        attributionPosition="top-right"
        minZoom={0.05}
        defaultViewport={start}
        onMoveEnd={(_, viewport) => {
          exploreStore.setState({ flow: viewport });
        }}
        onNodeMouseEnter={(_, n) => {
          onActive(n.id);
        }}
        onNodeMouseLeave={() => {
          onActive(null);
        }}
        onNodeClick={(_, n) => {
          onOpen(n.id);
        }}
      >
        <Controls position="bottom-right" showInteractive={false} />
      </ReactFlow>
    </div>
  );
}
