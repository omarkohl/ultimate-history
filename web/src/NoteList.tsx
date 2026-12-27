import { memo, useEffect, useRef } from "react";
import type { Note } from "./lib/api";
import { NOTE_TYPES } from "./lib/filter";
import { noteHash } from "./lib/route";
import { titleOf } from "./lib/text";
import { messages } from "./lib/messages";

const Row = memo(function Row({
  note,
  current,
}: {
  note: Note;
  current: boolean;
}) {
  const link = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
    if (current) {
      link.current?.scrollIntoView({ block: "nearest" });
    }
  }, [current]);
  return (
    <li>
      <a
        href={noteHash(note.id)}
        ref={link}
        className={`is-${note.type}`}
        aria-current={current ? "true" : undefined}
      >
        {titleOf(note)}
      </a>
    </li>
  );
});

interface Props {
  /** In the order of NOTE_TYPES. */
  notes: Note[];
  currentId: string | null;
}

export function NoteList({ notes, currentId }: Props) {
  return (
    <ul className="note-list" aria-label={messages().app.notesLabel}>
      {NOTE_TYPES.map((type) => {
        const group = notes.filter((n) => n.type === type);
        return (
          group.length > 0 && [
            <li key={type} className="list-group">
              {messages().types[type]}{" "}
              <span className="count">{group.length}</span>
            </li>,
            ...group.map((n) => (
              <Row key={n.id} note={n} current={n.id === currentId} />
            )),
          ]
        );
      })}
    </ul>
  );
}
