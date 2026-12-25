import { useState } from "react";
import { CardPreview } from "./CardPreview";
import type { Note } from "./lib/api";

export function PreviewButton({ note }: { note: Note }) {
  const [previewing, setPreviewing] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setPreviewing(true);
        }}
      >
        Preview Anki cards
      </button>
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
