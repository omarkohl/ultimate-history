import { useState } from "react";
import { CardPreview } from "./CardPreview";
import type { Note } from "./lib/api";
import { messages } from "./lib/messages";

export function PreviewButton({ note, title }: { note: Note; title: string }) {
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
          title={title}
          onClose={() => {
            setPreviewing(false);
          }}
        />
      )}
    </>
  );
}
