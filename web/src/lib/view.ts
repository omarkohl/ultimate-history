import { createStore } from "zustand/vanilla";
import type { Period } from "./axis";
import type { GapKind } from "./gaps";
import { isFiltered, NO_FILTER, type NoteFilter } from "./list";

export interface ViewFilter extends NoteFilter {
  period: Period | null;
  gap: GapKind | null;
}

export interface ViewState {
  filter: ViewFilter;
  /** The note to show and focus when the axis opens. */
  focus: string | null;
  timeline: { scale: number; left: number; top: number } | null;
}

export const NO_VIEW_FILTER: ViewFilter = {
  ...NO_FILTER,
  period: null,
  gap: null,
};

export const isViewFiltered = (f: ViewFilter) =>
  isFiltered(f) || f.period !== null || f.gap !== null;

/** Kept outside React, so a trip to the editor and back loses nothing. */
export const viewStore = createStore<ViewState>(() => ({
  filter: NO_VIEW_FILTER,
  focus: null,
  timeline: null,
}));
