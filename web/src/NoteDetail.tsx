import type { Note } from "./lib/api";

const FIELDS = [
  "known_for",
  "summary",
  "date_start",
  "date_end",
  "question",
  "answer",
  "text",
  "notes",
  "source_license",
] as const;

export function NoteDetail({ note }: { note: Note | null }) {
  if (note === null) {
    return <p>Select a note.</p>;
  }
  return (
    <article>
      <h2>{note.name || note.question || note.text}</h2>
      <dl>
        {FIELDS.filter((f) => note[f] !== "").map((f) => (
          <div key={f}>
            <dt>{f}</dt>
            <dd>{note[f]}</dd>
          </div>
        ))}
        {note.tags.length > 0 && (
          <div>
            <dt>tags</dt>
            <dd>{note.tags.join(", ")}</dd>
          </div>
        )}
      </dl>
    </article>
  );
}
