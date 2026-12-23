import { createStore } from "zustand/vanilla";
import type { GapKind } from "./gaps";

export interface ExploreState {
  text: string;
  tag: string;
  gap: GapKind | null;
  /** The note to show and focus when the axis opens. */
  focus: string | null;
  timeline: { scale: number; left: number; top: number } | null;
}

/** Kept outside React, so a trip to the editor and back loses nothing. */
export const exploreStore = createStore<ExploreState>(() => ({
  text: "",
  tag: "",
  gap: null,
  focus: null,
  timeline: null,
}));
