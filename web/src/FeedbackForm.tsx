import { useState } from "react";
import { Dialog } from "./Dialog";
import { Errors } from "./Errors";
import { postFeedback, type Note } from "./lib/api";
import { fieldLabel } from "./lib/editor";
import { partsOf, readContact, reasonOf, saveContact } from "./lib/feedback";
import { titleOf } from "./lib/text";
import { PrivacyDialog, type Operator } from "./Privacy";
import { messages } from "./lib/messages";

const MAX_TEXT = 2000;
const MAX_CONTACT = 200;

interface Props {
  about: Note | null;
  /** The field or other part of the note, null for all of it. */
  initialPart: string | null;
  privacy: Operator;
  onClose: () => void;
}

export function FeedbackForm({ about, initialPart, privacy, onClose }: Props) {
  const m = messages().feedback;
  const [text, setText] = useState("");
  const [part, setPart] = useState(about === null ? null : initialPart);
  const [contact, setContact] = useState(() =>
    readContact(window.localStorage),
  );
  const [state, setState] = useState<"open" | "sending" | "sent">("open");
  const [errors, setErrors] = useState<string[]>([]);
  const [reading, setReading] = useState(false);

  const send = async () => {
    setState("sending");
    setErrors([]);
    try {
      await postFeedback({
        text,
        note_id: about?.id ?? null,
        field: part,
        contact,
      });
      saveContact(window.localStorage, contact);
      setState("sent");
    } catch (e) {
      setErrors([reasonOf(e)]);
      setState("open");
    }
  };

  return (
    <>
      <Dialog title={m.title} onClose={onClose}>
        {state === "sent" ? (
          <>
            <p role="status">{m.thanks}</p>
            <button type="button" onClick={onClose}>
              {messages().close}
            </button>
          </>
        ) : (
          <form
            className="feedback-form"
            onSubmit={(e) => {
              e.preventDefault();
              if (state === "open" && text.trim() !== "") {
                void send();
              }
            }}
          >
            {about !== null && (
              <label>
                {m.about}
                <select
                  value={part ?? ""}
                  onChange={(e) => {
                    setPart(e.target.value === "" ? null : e.target.value);
                  }}
                >
                  <option value="">{m.whole}</option>
                  {partsOf(about.type).map((p) => (
                    <option key={p} value={p}>
                      {fieldLabel(p, about.type)}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label>
              {about === null ? m.message : m.wrong(titleOf(about))}
              <textarea
                rows={6}
                maxLength={MAX_TEXT}
                value={text}
                onChange={(e) => {
                  setText(e.target.value);
                }}
              />
            </label>
            <label>
              {m.contact}
              <input
                type="text"
                autoComplete="email"
                placeholder={m.contactHint}
                maxLength={MAX_CONTACT}
                value={contact}
                onChange={(e) => {
                  setContact(e.target.value);
                }}
              />
            </label>
            <p>
              <small>
                {m.only}{" "}
                <button
                  type="button"
                  className="link"
                  onClick={() => {
                    setReading(true);
                  }}
                >
                  {messages().privacy}
                </button>
              </small>
            </p>
            <Errors messages={errors} />
            <div className="dialog-actions">
              <button type="submit" aria-disabled={state === "sending"}>
                {m.send}
              </button>
              <button type="button" onClick={onClose}>
                {messages().cancel}
              </button>
            </div>
          </form>
        )}
      </Dialog>
      {reading && (
        <PrivacyDialog
          privacy={privacy}
          onClose={() => {
            setReading(false);
          }}
        />
      )}
    </>
  );
}
