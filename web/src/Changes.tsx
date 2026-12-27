import type { ReactNode } from "react";
import type { DraftChange } from "./lib/api";
import { byNote, changeLabel, difference } from "./lib/draft";
import { noteHash } from "./lib/route";
import { messages } from "./lib/messages";

interface Props {
  changes: DraftChange[];
  /** Follows a link to a note. */
  onOpen: () => void;
  actions: (change: DraftChange) => ReactNode;
}

/** The old and the new text of each change, as plain text. */
export function Changes({ changes, onOpen, actions }: Props) {
  return (
    <ul className="changes">
      {byNote(changes).map((note) => (
        <li key={note.changes[0]?.key}>
          <h3>
            {note.noteId === null ? (
              note.title
            ) : (
              <a href={noteHash(note.noteId)} onClick={onOpen}>
                {note.title}
              </a>
            )}
          </h3>
          <ul>
            {note.changes.map((change) => (
              <li key={change.key} aria-label={changeLabel(change)}>
                <h4>{changeLabel(change)}</h4>
                <Texts change={change} />
                {actions(change)}
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  );
}

function Texts({ change }: { change: DraftChange }) {
  const text = difference(change.old, change.new);
  return (
    <>
      <p className="change-text">
        {text.start}
        {text.old !== "" && <del>{text.old}</del>}
        {text.new !== "" && <ins>{text.new}</ins>}
        {text.end}
      </p>
      {change.image !== null && (
        <img src={change.image} alt={messages().changes.newPicture} />
      )}
      {change.conflict !== null && (
        <p className="change-text conflict">
          <strong>{messages().changes.meantime}</strong> {change.conflict}
        </p>
      )}
    </>
  );
}
