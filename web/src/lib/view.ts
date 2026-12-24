import { createStore } from "zustand/vanilla";
import { NO_FILTER, type NoteFilter } from "./filter";

export interface ViewState {
  filter: NoteFilter;
  timeline: { scale: number; left: number; top: number } | null;
}

/** Kept outside React, so a change of the view loses nothing. */
export const viewStore = createStore<ViewState>(() => ({
  filter: NO_FILTER,
  timeline: null,
}));

export const setFilter = (filter: NoteFilter) => {
  viewStore.setState({ filter });
};
