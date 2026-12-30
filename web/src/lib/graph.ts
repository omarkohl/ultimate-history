import Graph from "graphology";
import type { Note, Relation } from "./api";
import { yearOf } from "./axis";
import { shorten } from "./editor";
import { cycleIndex } from "./focus";
import { titleOf } from "./text";
import { dateRange } from "./spans";

interface NodeAttrs {
  id: string;
  label: string;
  type: Note["type"];
  dates: string;
  picture: string;
  year: number;
}
interface EdgeAttrs {
  description: string;
  important: boolean;
}
export type NoteGraph = Graph<NodeAttrs, EdgeAttrs>;

export interface HoodNode extends NodeAttrs {
  guid: string;
}

export interface Neighbor extends HoodNode {
  /** Descriptions of center -> neighbor and neighbor -> center, null if absent. */
  to: string | null;
  from: string | null;
  /** On the card of the center, on the card of the neighbor. */
  important: boolean;
  importantBack: boolean;
}

export interface Neighborhood {
  center: HoodNode;
  left: Neighbor[];
  right: Neighbor[];
}

export function buildGraph(
  notes: Note[],
  relations: Relation[],
  thisYear: number,
): NoteGraph {
  const graph: NoteGraph = new Graph({ type: "directed" });
  for (const n of notes) {
    graph.addNode(n.guid, {
      id: n.id,
      label: shorten(titleOf(n), 60),
      type: n.type,
      dates: dateRange(n, thisYear),
      picture: n.picture,
      year: yearOf(n.date_start) ?? Infinity,
    });
  }
  for (const r of relations) {
    if (
      r.source_guid !== r.target_guid &&
      graph.hasNode(r.source_guid) &&
      graph.hasNode(r.target_guid)
    ) {
      graph.mergeDirectedEdgeWithKey(
        `${r.source_guid}>${r.target_guid}`,
        r.source_guid,
        r.target_guid,
        { description: r.description, important: r.important },
      );
    }
  }
  return graph;
}

export function neighborhood(
  graph: NoteGraph,
  guid: string,
): Neighborhood | null {
  if (!graph.hasNode(guid)) {
    return null;
  }
  const edge = (source: string, target: string) => {
    const key = graph.edge(source, target);
    return key === undefined ? null : graph.getEdgeAttributes(key);
  };
  const neighbors = graph
    .neighbors(guid)
    .map((g): Neighbor => {
      const to = edge(guid, g);
      const from = edge(g, guid);
      return {
        guid: g,
        ...graph.getNodeAttributes(g),
        to: to?.description ?? null,
        from: from?.description ?? null,
        important: to?.important === true,
        importantBack: from?.important === true,
      };
    })
    .sort((a, b) =>
      a.year === b.year ? a.label.localeCompare(b.label) : a.year - b.year,
    );
  return {
    center: { guid, ...graph.getNodeAttributes(guid) },
    left: neighbors.filter((n) => n.type === "person"),
    right: neighbors.filter((n) => n.type !== "person"),
  };
}

const RADIUS = 30;
const NODE_HEIGHT = 40;
const ROW = NODE_HEIGHT + 6;
const PADDING = 12;
const CORNER = 8;

interface Placed {
  /** The middle of the node. */
  y: number;
  /** SVG path from the node to the center. */
  edge: string;
}

export interface HoodLayout {
  height: number;
  nodeWidth: number;
  nodeHeight: number;
  radius: number;
  center: { x: number; y: number };
  left: Placed[];
  right: Placed[];
}

function bracket(
  from: { x: number; y: number },
  trunk: number,
  to: typeof from,
) {
  const dy = to.y - from.y;
  const r = Math.min(CORNER, Math.abs(dy) / 2);
  if (r < 0.5) {
    return `M${String(from.x)} ${String(from.y)} H${String(to.x)}`;
  }
  const down = Math.sign(dy) * r;
  const inward = Math.sign(to.x - from.x) * r;
  return [
    `M${String(from.x)} ${String(from.y)}`,
    `H${String(trunk - inward)}`,
    `Q${String(trunk)} ${String(from.y)} ${String(trunk)} ${String(from.y + down)}`,
    `V${String(to.y - down)}`,
    `Q${String(trunk)} ${String(to.y)} ${String(trunk + inward)} ${String(to.y)}`,
    `H${String(to.x)}`,
  ].join(" ");
}

export function hoodLayout(
  left: number,
  right: number,
  box: { width: number; height: number; scrollTop: number },
): HoodLayout {
  const rows = Math.max(left, right) * ROW + 2 * PADDING;
  const height = Math.max(rows, box.height);
  const scroll = Math.min(Math.max(box.scrollTop, 0), height - box.height);
  const center = { x: box.width / 2, y: scroll + box.height / 2 };
  const gap = Math.min(Math.max(box.width * 0.09, 26), 90);
  const nodeWidth = Math.max(box.width / 2 - RADIUS - gap, 40);
  const column = (count: number, side: 1 | -1): Placed[] =>
    Array.from({ length: count }, (_, i) => {
      const y = height / 2 + (i - (count - 1) / 2) * ROW;
      const inner = center.x + side * (box.width / 2 - nodeWidth);
      const rim = center.x + side * RADIUS;
      return {
        y,
        edge: bracket({ x: inner, y }, (inner + rim) / 2, {
          x: rim,
          y: center.y,
        }),
      };
    });
  return {
    height,
    nodeWidth,
    nodeHeight: NODE_HEIGHT,
    radius: RADIUS,
    center,
    left: column(left, -1),
    right: column(right, 1),
  };
}

export function moveSelection(
  hood: { left: string[]; right: string[] },
  current: string | null,
  key: string,
): string | null {
  if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(key)) {
    return null;
  }
  const { left, right } = hood;
  const sideways =
    key === "ArrowRight" ? right : key === "ArrowLeft" ? left : null;
  const column = [left, right].find(
    (c) => current !== null && c.includes(current),
  );
  if (current === null || !column) {
    const first = sideways ?? left;
    return (first.length > 0 ? first : [...left, ...right])[0] ?? null;
  }
  const index = column.indexOf(current);
  if (sideways === null) {
    return column[cycleIndex(column.length, index, key === "ArrowUp")] ?? null;
  }
  if (sideways === column || sideways.length === 0) {
    return current;
  }
  const offset = index - (column.length - 1) / 2;
  const row = Math.floor((sideways.length - 1) / 2 + offset + 0.5);
  return sideways[Math.min(Math.max(row, 0), sideways.length - 1)] ?? null;
}
