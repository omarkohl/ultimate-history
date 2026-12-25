import { useState } from "react";
import { CardPreview } from "./CardPreview";
import type { Note } from "./lib/api";
import { titleOf } from "./lib/text";

export function NoteHead({ note }: { note: Note }) {
  const [previewing, setPreviewing] = useState(false);
  return (
    <>
      <div className="note-head">
        <h2>{titleOf(note)}</h2>
        <button
          type="button"
          onClick={() => {
            setPreviewing(true);
          }}
        >
          Preview Anki cards
        </button>
      </div>
      {previewing && (
        <CardPreview
          note={note}
          onClose={() => {
            setPreviewing(false);
          }}
        />
      )}
    </>
  );
}
