import { useId, useState } from "react";
import { Errors } from "./Errors";
import type { Snapshot } from "./lib/api";
import { availableTags } from "./lib/editor";
import type { TagNames } from "./lib/tags";
import { messages } from "./lib/messages";

interface Props {
  tags: string[];
  vocabulary: Snapshot["tags"];
  names: TagNames;
  errors: string[];
  onChange: (tags: string[]) => void;
}

export function TagEditor({
  tags,
  vocabulary,
  names,
  errors,
  onChange,
}: Props) {
  const m = messages().tagEditor;
  const id = useId();
  const [input, setInput] = useState("");
  const [local, setLocal] = useState("");
  const nameOf = (tag: string) => names.get(tag) ?? tag;
  const options = availableTags(vocabulary, tags);
  const problems = local === "" ? errors : [local, ...errors];

  const add = () => {
    const typed = input.trim();
    const tag = options.find((o) => nameOf(o) === typed) ?? typed;
    if (tag === "") {
      return;
    }
    if (!options.includes(tag)) {
      setLocal(m.unknown(tag));
      return;
    }
    setLocal("");
    setInput("");
    onChange([...tags, tag]);
  };

  return (
    <div className="tag-editor" role="group" aria-label={messages().tags}>
      <ul>
        {tags.map((t) => (
          <li key={t}>
            {nameOf(t)}{" "}
            <button
              type="button"
              className="removes"
              aria-label={m.remove(nameOf(t))}
              onClick={() => {
                onChange(tags.filter((x) => x !== t));
              }}
            >
              x
            </button>
          </li>
        ))}
      </ul>
      <label htmlFor={`${id}-input`}>{m.add}</label>
      <div className="add-tag">
        <input
          id={`${id}-input`}
          list={`${id}-options`}
          value={input}
          aria-invalid={problems.length > 0}
          aria-describedby={problems.length > 0 ? `${id}-errors` : undefined}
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
          {messages().add}
        </button>
      </div>
      <datalist id={`${id}-options`}>
        {options.map((o) => (
          <option key={o} value={nameOf(o)} />
        ))}
      </datalist>
      <Errors id={`${id}-errors`} messages={problems} />
    </div>
  );
}
