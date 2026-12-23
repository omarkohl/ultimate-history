import { createStore } from "zustand/vanilla";
import type { GapKind } from "./gaps";
import type { Link, Timeline, TimelineItem } from "./timeline";

/** What each explore view gets, so the three can be compared. */
export interface ViewProps {
  timeline: Timeline;
  items: TimelineItem[];
  active: string | null;
  related: Map<string, Link>;
  onActive: (guid: string | null) => void;
  onOpen: (guid: string) => void;
}

export interface ExploreState {
  text: string;
  tag: string;
  gap: GapKind | null;
  /** The note to show and focus when a view opens. */
  focus: string | null;
  timeline: { scale: number; left: number; top: number } | null;
  flow: { x: number; y: number; zoom: number } | null;
  cytoscape: { pan: { x: number; y: number }; zoom: number } | null;
}

/** Kept outside React, so a trip to the editor and back loses nothing. */
export const exploreStore = createStore<ExploreState>(() => ({
  text: "",
  tag: "",
  gap: null,
  focus: null,
  timeline: null,
  flow: null,
  cytoscape: null,
}));
