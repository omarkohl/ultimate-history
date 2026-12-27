import type { NoteType } from "./api";
import { messages } from "./messages";
import type { Messages } from "./messages/en";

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
  text?: keyof Messages["keys"];
}

const BINDINGS: Binding[] = [
  {
    combos: ["Ctrl+k"],
    action: "palette",
    keys: "Ctrl+K",
    text: "palette",
  },
  {
    combos: ["/"],
    action: "filter",
    keys: "/",
    text: "filter",
  },
  { combos: ["j"], action: "next", keys: "j", text: "next" },
  { combos: ["k"], action: "prev", keys: "k", text: "prev" },
  {
    combos: ["1"],
    action: "type-person",
    keys: "1-5",
    text: "types",
  },
  { combos: ["2"], action: "type-event", keys: "" },
  { combos: ["3"], action: "type-qa", keys: "" },
  { combos: ["4"], action: "type-cloze", keys: "" },
  { combos: ["5"], action: "type-period", keys: "" },
  {
    combos: ["e", "Enter"],
    action: "edit",
    keys: "e / Enter",
    text: "edit",
  },
  {
    combos: ["Ctrl+Enter"],
    action: "save",
    keys: "Ctrl+Enter",
    text: "save",
  },
  { combos: ["Escape"], action: "cancel", keys: "Esc", text: "cancel" },
  {
    combos: ["r"],
    action: "add-relation",
    keys: "r",
    text: "addRelation",
  },
  { combos: ["g"], action: "graph", keys: "g", text: "graph" },
  {
    combos: ["n"],
    action: "new-note",
    keys: "n",
    text: "newNote",
  },
  {
    combos: ["a"],
    action: "toggle-anki",
    keys: "a",
    text: "toggleAnki",
  },
  { combos: ["u"], action: "undo", keys: "u", text: "undo" },
  {
    combos: ["v"],
    action: "timeline",
    keys: "v",
    text: "timeline",
  },
  {
    combos: ["l"],
    action: "toggle-list",
    keys: "l",
    text: "toggleList",
  },
  {
    combos: ["h"],
    action: "toggle-graph",
    keys: "h",
    text: "toggleGraph",
  },
  { combos: ["Ctrl+s"], action: "sync", keys: "Ctrl+S", text: "sync" },
  { combos: ["?"], action: "help", keys: "?", text: "help" },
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
  return BINDINGS.flatMap(({ action, keys, text }) =>
    text !== undefined && allowed(action)
      ? [{ keys, description: messages().keys[text] }]
      : [],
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
