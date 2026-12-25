import { useId, useState } from "react";
import { Errors } from "./Errors";
import type { Snapshot } from "./lib/api";
import { availableTags } from "./lib/editor";

interface Props {
  tags: string[];
  vocabulary: Snapshot["tags"];
  errors: string[];
  onChange: (tags: string[]) => void;
}

export function TagEditor({ tags, vocabulary, errors, onChange }: Props) {
  const id = useId();
  const [input, setInput] = useState("");
  const [local, setLocal] = useState("");
  const options = availableTags(vocabulary, tags);
  const messages = local === "" ? errors : [local, ...errors];

  const add = () => {
    const tag = input.trim();
    if (tag === "") {
      return;
    }
    if (!options.includes(tag)) {
      setLocal(`"${tag}" is not an unused tag of the vocabulary`);
      return;
    }
    setLocal("");
    setInput("");
    onChange([...tags, tag]);
  };

  return (
    <div className="tag-editor" role="group" aria-label="Tags">
      <ul>
        {tags.map((t) => (
          <li key={t}>
            {t}{" "}
            <button
              type="button"
              aria-label={`Remove tag ${t}`}
              onClick={() => {
                onChange(tags.filter((x) => x !== t));
              }}
            >
              x
            </button>
          </li>
        ))}
      </ul>
      <label htmlFor={`${id}-input`}>Add tag</label>
      <div className="add-tag">
        <input
          id={`${id}-input`}
          list={`${id}-options`}
          value={input}
          aria-invalid={messages.length > 0}
          aria-describedby={messages.length > 0 ? `${id}-errors` : undefined}
          onChange={(e) => {
            setInput(e.target.value);
            setLocal("");
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.ctrlKey && !e.metaKey) {
              e.preventDefault();
              add();
            } else if (e.key === "Escape") {
              e.currentTarget.blur();
              e.stopPropagation();
            }
          }}
        />
        <button type="button" className="touch-only" onClick={add}>
          Add
        </button>
      </div>
      <datalist id={`${id}-options`}>
        {options.map((o) => (
          <option key={o} value={o} />
        ))}
      </datalist>
      <Errors id={`${id}-errors`} messages={messages} />
    </div>
  );
}
