export type NoteType = "person" | "event" | "qa" | "cloze" | "period";
export type GapKind =
  | "no-relations"
  | "missing-reverse"
  | "free-slots"
  | "missing-english"
  | "missing-translation"
  | "old-translation";
export type GroupType = "person" | "event" | "period" | "card";
