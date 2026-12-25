import { useState } from "react";
import { Dialog } from "./Dialog";
import { Errors } from "./Errors";
import { postFeedback, type Note } from "./lib/api";
import { reasonOf } from "./lib/feedback";
import { titleOf } from "./lib/text";
import { PrivacyDialog, type Operator } from "./Privacy";

const MAX_TEXT = 2000;

interface Props {
  about: Note | null;
  privacy: Operator;
  onClose: () => void;
}

export function FeedbackForm({ about, privacy, onClose }: Props) {
  const [text, setText] = useState("");
  const [state, setState] = useState<"open" | "sending" | "sent">("open");
  const [errors, setErrors] = useState<string[]>([]);
  const [reading, setReading] = useState(false);

  const send = async () => {
    setState("sending");
    setErrors([]);
    try {
      await postFeedback(text, about?.id ?? null);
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
            <p>
              <small>
                You get no answer, except if you write how to reach you.{" "}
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
