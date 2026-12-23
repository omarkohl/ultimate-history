import Graph from "graphology";
import type { Note, Relation } from "./api";
import { shorten } from "./editor";
import { cycleIndex } from "./focus";

type NodeAttrs = Pick<GraphNode, "id" | "label" | "type">;
type EdgeAttrs = Pick<GraphEdge, "description" | "inAnki">;
export type NoteGraph = Graph<NodeAttrs, EdgeAttrs>;

export interface GraphNode {
  guid: string;
  id: string;
  label: string;
  type: Note["type"];
  x: number;
  y: number;
}

export interface GraphEdge {
  id: string;
  source: string;
  target: string;
  description: string;
  inAnki: boolean;
}

export interface Neighborhood {
  center: GraphNode;
  neighbors: GraphNode[];
  edges: GraphEdge[];
}

const RADIUS = 260;

function plainLabel(n: Note): string {
  const text = (n.name || n.question || n.text)
    .replace(/\{\{c\d+::(.*?)(?:::.*?)?\}\}/g, "$1")
    .replace(/<[^>]*>/g, "")
    .trim();
  return shorten(text, 60);
}

export function buildGraph(notes: Note[], relations: Relation[]): NoteGraph {
  const graph: NoteGraph = new Graph({ type: "directed" });
  for (const n of notes) {
    graph.addNode(n.guid, {
      id: n.id,
      label: plainLabel(n),
      type: n.type,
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
        { description: r.description, inAnki: r.in_anki },
      );
    }
  }
  return graph;
}

function node(graph: NoteGraph, guid: string, x: number, y: number): GraphNode {
  const a = graph.getNodeAttributes(guid) as Omit<
    GraphNode,
    "guid" | "x" | "y"
  >;
  return { guid, ...a, x, y };
}

export function neighborhood(
  graph: NoteGraph,
  guid: string,
): Neighborhood | null {
  if (!graph.hasNode(guid)) {
    return null;
  }
  const label = (g: string) => graph.getNodeAttribute(g, "label");
  const guids = graph
    .neighbors(guid)
    .filter((g) => g !== guid)
    .sort((a, b) => label(a).localeCompare(label(b)));
  return {
    center: node(graph, guid, 0, 0),
    neighbors: guids.map((g, i) => {
      const angle = (2 * Math.PI * i) / guids.length - Math.PI / 2;
      return node(graph, g, RADIUS * Math.cos(angle), RADIUS * Math.sin(angle));
    }),
    edges: graph.edges(guid).map((key) => ({
      id: key,
      source: graph.source(key),
      target: graph.target(key),
      description: graph.getEdgeAttribute(key, "description"),
      inAnki: graph.getEdgeAttribute(key, "inAnki"),
    })),
  };
}

const FORWARD = ["ArrowRight", "ArrowDown"];
const BACKWARD = ["ArrowLeft", "ArrowUp"];

export function moveSelection(
  guids: string[],
  current: string | null,
  key: string,
): string | null {
  const backwards = BACKWARD.includes(key);
  if (guids.length === 0 || !(backwards || FORWARD.includes(key))) {
    return null;
  }
  const next = cycleIndex(
    guids.length,
    current === null ? -1 : guids.indexOf(current),
    backwards,
  );
  return guids[next] ?? null;
}
