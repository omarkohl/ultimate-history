import { useDialogFocus } from "./hooks";

const REPOSITORY = "https://github.com/omarkohl/ultimate-history";

const LICENSE = "https://creativecommons.org/licenses/by-sa/4.0/";

const Rights = () => (
  <>
    Source code and data on <a href={REPOSITORY}>GitHub</a>. Text:{" "}
    <a href={LICENSE}>CC BY-SA 4.0</a>. Pictures: see “Source & license” of each
    note.
  </>
);

interface FooterProps {
  onOpen: () => void;
  /** Null where the site has no feedback. */
  onFeedback: (() => void) | null;
  onPrivacy: (() => void) | null;
}

export function AboutFooter({ onOpen, onFeedback, onPrivacy }: FooterProps) {
  return (
    <footer aria-label="About">
      <p>
        <button type="button" onClick={onOpen}>
          What is this site?
        </button>{" "}
        {onFeedback && (
          <button type="button" onClick={onFeedback}>
            Feedback
          </button>
        )}{" "}
        {onPrivacy && (
          <button type="button" onClick={onPrivacy}>
            Privacy
          </button>
        )}{" "}
        <Rights />
      </p>
    </footer>
  );
}

export function AboutDialog({
  onClose,
  onFeedback,
  onPrivacy,
}: Omit<FooterProps, "onOpen"> & { onClose: () => void }) {
  const dialog = useDialogFocus();
  return (
    <div
      className="overlay"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        className="dialog about"
        ref={dialog}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-labelledby="about-title"
      >
        <h2 id="about-title">About Ultimate History</h2>
        <p>
          History is easier to remember when you know how things connect. This
          site shows persons, events and periods, and says in one sentence how
          each one relates to the others. Start page of the project:{" "}
          <a href="https://ultimatehistory.org/">ultimatehistory.org</a>.
        </p>
        <h3>Look around</h3>
        <p>
          The <strong>Timeline</strong> shows who lived when, and what happened.
          Select a bar to see its relations. The <strong>List</strong> has the
          full text of each note, with a graph of its neighbors. Use the filter
          at the top to see only one region, century or topic.
        </p>
        <h3>Learn it</h3>
        <p>
          All of this is also a free deck for{" "}
          <a href="https://apps.ankiweb.net/">Anki</a>, a flashcard program that
          shows you each card again just before you forget it.{" "}
          <a href="https://ankiweb.net/shared/info/1816180599">Get the deck</a>.
        </p>
        <h3>Found a mistake?</h3>
        <p>
          {onFeedback && (
            <>
              <button type="button" className="link" onClick={onFeedback}>
                Tell us
              </button>
              , without an account, or sign in with GitHub and suggest a
              correction.{" "}
            </>
          )}
          The project is open source: you can also{" "}
          <a href={`${REPOSITORY}/issues`}>report it on GitHub</a>, or{" "}
          <a href={`${REPOSITORY}/blob/main/CONTRIBUTING.md`}>
            help to improve the content
          </a>
          .
        </p>
        <p>
          <Rights />{" "}
          {onPrivacy && (
            <button type="button" className="link" onClick={onPrivacy}>
              Privacy
            </button>
          )}
        </p>
        <button type="button" onClick={onClose}>
          Close
        </button>
      </div>
    </div>
  );
}
