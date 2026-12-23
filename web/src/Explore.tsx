import { lazy, Suspense, useMemo, useState } from "react";
import type { Note, Relation } from "./lib/api";
import type { ExploreLib } from "./lib/route";
import { buildTimeline } from "./lib/timeline";

const ExploreFlow = lazy(() => import("./ExploreFlow"));
const ExploreCytoscape = lazy(() => import("./ExploreCytoscape"));

interface Props {
  lib: ExploreLib;
  notes: Note[];
  relations: Relation[];
  onOpen: (id: string) => void;
}

export function Explore({ lib, notes, relations, onOpen }: Props) {
  const timeline = useMemo(
    () => buildTimeline(notes, relations),
    [notes, relations],
  );
  const [timing, setTiming] = useState("");
  const View = lib === "flow" ? ExploreFlow : ExploreCytoscape;

  return (
    <section className="explore" aria-label="Explore (prototype)">
      <nav aria-label="Library">
        <a href="#/explore/flow" aria-current={lib === "flow"}>
          React Flow
        </a>{" "}
        <a href="#/explore/cytoscape" aria-current={lib === "cytoscape"}>
          Cytoscape.js
        </a>{" "}
        <span data-testid="explore-info">
          {timeline.items.length} nodes, {timeline.edges.length} edges
          {timeline.skipped > 0
            ? `, ${String(timeline.skipped)} without a usable start date not shown`
            : ""}
          {timing === "" ? "" : `, ready in ${timing} ms`}
        </span>
      </nav>
      <Suspense fallback={<p>Loading...</p>}>
        <View
          key={lib}
          timeline={timeline}
          onOpen={onOpen}
          onReady={setTiming}
        />
      </Suspense>
    </section>
  );
}
