import { createStore } from "zustand/vanilla";
import type { Period } from "./axis";
import type { GapKind } from "./gaps";
import { isFiltered, NO_FILTER, type NoteFilter } from "./list";

export interface ExploreFilter extends NoteFilter {
  period: Period | null;
  gap: GapKind | null;
}

export interface ExploreState {
  filter: ExploreFilter;
  /** The note to show and focus when the axis opens. */
  focus: string | null;
  timeline: { scale: number; left: number; top: number } | null;
}

export const NO_EXPLORE_FILTER: ExploreFilter = {
  ...NO_FILTER,
  period: null,
  gap: null,
};

export const isExploreFiltered = (f: ExploreFilter) =>
  isFiltered(f) || f.period !== null || f.gap !== null;

/** Kept outside React, so a trip to the editor and back loses nothing. */
export const exploreStore = createStore<ExploreState>(() => ({
  filter: NO_EXPLORE_FILTER,
  focus: null,
  timeline: null,
}));
