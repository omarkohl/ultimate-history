import type { NoteType } from "./api";

export type Action =
  | "palette"
  | "filter"
  | "next"
  | "prev"
  | "type-person"
  | "type-event"
  | "type-qa"
  | "type-cloze"
  | "type-period"
  | "edit"
  | "save"
  | "cancel"
  | "add-relation"
  | "graph"
  | "new-note"
  | "toggle-anki"
  | "undo"
  | "timeline"
  | "toggle-list"
  | "toggle-graph"
  | "sync"
  | "help";

export interface KeyInput {
  key: string;
  ctrl: boolean;
  alt: boolean;
  shift: boolean;
  typing: boolean;
  interactive: boolean;
  composing: boolean;
}

interface Binding {
  combos: string[];
  action: Action;
  keys: string;
  description: string;
}

const BINDINGS: Binding[] = [
  {
    combos: ["Ctrl+k"],
    action: "palette",
    keys: "Ctrl+K",
    description: "Jump to a note or run an action",
  },
  {
    combos: ["/"],
    action: "filter",
    keys: "/",
    description: "Search and filter",
  },
  { combos: ["j"], action: "next", keys: "j", description: "Next in list" },
  { combos: ["k"], action: "prev", keys: "k", description: "Previous in list" },
  {
    combos: ["1"],
    action: "type-person",
    keys: "1-5",
    description:
      "Show only a type, or all again (person, event, QA, cloze, period)",
  },
  { combos: ["2"], action: "type-event", keys: "", description: "" },
  { combos: ["3"], action: "type-qa", keys: "", description: "" },
  { combos: ["4"], action: "type-cloze", keys: "", description: "" },
  { combos: ["5"], action: "type-period", keys: "", description: "" },
  {
    combos: ["e", "Enter"],
    action: "edit",
    keys: "e / Enter",
    description: "Edit focused field",
  },
  {
    combos: ["Ctrl+Enter"],
    action: "save",
    keys: "Ctrl+Enter",
    description: "Save",
  },
  { combos: ["Escape"], action: "cancel", keys: "Esc", description: "Cancel" },
  {
    combos: ["r"],
    action: "add-relation",
    keys: "r",
    description: "Add relation",
  },
  { combos: ["g"], action: "graph", keys: "g", description: "Focus graph" },
  {
    combos: ["n"],
    action: "new-note",
    keys: "n",
    description: "New note",
  },
  {
    combos: ["a"],
    action: "toggle-anki",
    keys: "a",
    description: "Mark the focused relation as important",
  },
  { combos: ["u"], action: "undo", keys: "u", description: "Undo last change" },
  {
    combos: ["v"],
    action: "timeline",
    keys: "v",
    description: "Switch between the timeline and the list",
  },
  {
    combos: ["l"],
    action: "toggle-list",
    keys: "l",
    description: "Hide or show the list",
  },
  {
    combos: ["h"],
    action: "toggle-graph",
    keys: "h",
    description: "Hide or show the graph",
  },
  { combos: ["Ctrl+s"], action: "sync", keys: "Ctrl+S", description: "Sync" },
  { combos: ["?"], action: "help", keys: "?", description: "Show this help" },
];

const BY_COMBO = new Map(
  BINDINGS.flatMap((b) => b.combos.map((c) => [c, b.action] as const)),
);

export function resolveKey(input: KeyInput): Action | null {
  if (input.alt || input.composing || (input.shift && input.key !== "?")) {
    return null;
  }
  if (input.interactive && !input.ctrl && [" ", "Enter"].includes(input.key)) {
    return null;
  }
  const name = input.key.length === 1 ? input.key.toLowerCase() : input.key;
  const combo = input.ctrl ? `Ctrl+${name}` : name;
  const action = BY_COMBO.get(combo) ?? null;
  if (input.typing && !input.ctrl && action !== "cancel") {
    return null;
  }
  return action;
}

export function helpRows(
  allowed: (action: Action) => boolean = () => true,
): { keys: string; description: string }[] {
  return BINDINGS.filter((b) => b.keys !== "" && allowed(b.action)).map(
    ({ keys, description }) => ({
      keys,
      description,
    }),
  );
}

const ACTIONS = new Set<string>(BINDINGS.map((b) => b.action));

export function isAction(id: string): id is Action {
  return ACTIONS.has(id);
}

const TYPE_ACTIONS: Partial<Record<Action, NoteType>> = {
  "type-person": "person",
  "type-event": "event",
  "type-qa": "qa",
  "type-cloze": "cloze",
  "type-period": "period",
};

export function actionNoteType(action: Action): NoteType | null {
  return TYPE_ACTIONS[action] ?? null;
}
