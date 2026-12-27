import { useState } from "react";
import { CardPreview } from "./CardPreview";
import type { Note } from "./lib/api";
import { messages } from "./lib/messages";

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
        {messages().previewCards}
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
