import { createStore } from "zustand/vanilla";
import { NO_FILTER, type NoteFilter } from "./filter";

export type Scaling = "linear" | "log";

interface Place {
  scale: number;
  /** The year around which the axis lies. */
  around: number;
  left: number;
  top: number;
}

export interface ViewState {
  filter: NoteFilter;
  scaling: Scaling;
  /** Each scaling keeps its own place, so a look at all time loses nothing. */
  places: Record<Scaling, Place | null>;
  /** The card of the selected note is one line, on a phone. */
  smallCard: boolean;
}

/** Kept outside React, so a change of the view loses nothing. */
export const viewStore = createStore<ViewState>(() => ({
  filter: NO_FILTER,
  scaling: "linear",
  places: { linear: null, log: null },
  smallCard: false,
}));

export const setFilter = (filter: NoteFilter) => {
  viewStore.setState({ filter });
};

export const setScaling = (scaling: Scaling) => {
  viewStore.setState({ scaling });
};

export const setSmallCard = (smallCard: boolean) => {
  viewStore.setState({ smallCard });
};

export const setPlace = (scaling: Scaling, place: Place) => {
  viewStore.setState(({ places }) => ({
    places: { ...places, [scaling]: place },
  }));
};
