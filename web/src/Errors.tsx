import { useEffect, useRef } from "react";

interface Props {
  messages: string[];
  id?: string;
}

/** Put it directly below the control that caused the errors. */
export function Errors({ messages, id }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const text = messages.join("\n");
  useEffect(() => {
    box.current?.scrollIntoView({ block: "nearest" });
  }, [text]);
  if (messages.length === 0) {
    return null;
  }
  return (
    <div ref={box} id={id} role="alert" className="errors">
      {messages.map((m, i) => (
        <p key={i}>{m}</p>
      ))}
    </div>
  );
}
