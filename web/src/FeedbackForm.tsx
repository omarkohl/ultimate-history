import { useState } from "react";
import { Dialog } from "./Dialog";
import { Errors } from "./Errors";
import { postFeedback, type Note } from "./lib/api";
import { fieldLabel } from "./lib/editor";
import { partsOf, readContact, reasonOf, saveContact } from "./lib/feedback";
import { titleOf } from "./lib/text";
import { PrivacyDialog, type Operator } from "./Privacy";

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
      <Dialog title="Send feedback" onClose={onClose}>
        {state === "sent" ? (
          <>
            <p role="status">Thank you! An editor will read your message.</p>
            <button type="button" onClick={onClose}>
              Close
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
                About
                <select
                  value={part ?? ""}
                  onChange={(e) => {
                    setPart(e.target.value === "" ? null : e.target.value);
                  }}
                >
                  <option value="">The whole note</option>
                  {partsOf(about.type).map((p) => (
                    <option key={p} value={p}>
                      {fieldLabel(p, about.type)}
                    </option>
                  ))}
                </select>
              </label>
            )}
            <label>
              {about === null ? (
                "Your message"
              ) : (
                <>
                  What is wrong or missing in “{titleOf(about)}”? A source
                  helps.
                </>
              )}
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
              How can we reach you? (optional)
              <input
                type="text"
                autoComplete="email"
                placeholder="E-mail address or GitHub name"
                maxLength={MAX_CONTACT}
                value={contact}
                onChange={(e) => {
                  setContact(e.target.value);
                }}
              />
            </label>
            <p>
              <small>
                Only the editors see this. Your browser keeps the contact for
                your next message.{" "}
                <button
                  type="button"
                  className="link"
                  onClick={() => {
                    setReading(true);
                  }}
                >
                  Privacy
                </button>
              </small>
            </p>
            <Errors messages={errors} />
            <div className="dialog-actions">
              <button type="submit" aria-disabled={state === "sending"}>
                Send
              </button>
              <button type="button" onClick={onClose}>
                Cancel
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
