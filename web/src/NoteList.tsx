import { useEffect, useRef } from "react";
import type { Note } from "./lib/api";
import { noteHash } from "./lib/route";
import { titleOf } from "./lib/text";

interface Props {
  notes: Note[];
  currentId: string | null;
}

export function NoteList({ notes, currentId }: Props) {
  const current = useRef<HTMLAnchorElement | null>(null);
  useEffect(() => {
    current.current?.scrollIntoView({ block: "nearest" });
  }, [currentId]);

  return (
    <ul className="note-list" aria-label="Notes">
      {notes.map((n) => (
        <li key={n.id}>
          <a
            href={noteHash(n.id)}
            ref={n.id === currentId ? current : null}
            aria-current={n.id === currentId ? "true" : undefined}
          >
            {titleOf(n)}
          </a>
        </li>
      ))}
    </ul>
  );
}
