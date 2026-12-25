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

export function AboutFooter({
  short,
  onOpen,
}: {
  short: boolean;
  onOpen: () => void;
}) {
  return (
    <footer aria-label="About">
      <p>
        <button type="button" onClick={onOpen}>
          What is this site?
        </button>{" "}
        {short ? (
          <>
            <a href={REPOSITORY}>GitHub</a> <a href={LICENSE}>CC BY-SA 4.0</a>
          </>
        ) : (
          <Rights />
        )}
      </p>
    </footer>
  );
}

export function AboutDialog({ onClose }: { onClose: () => void }) {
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
          each one relates to the others.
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
          The project is open source.{" "}
          <a href={`${REPOSITORY}/issues`}>Report it on GitHub</a>, or{" "}
          <a href={`${REPOSITORY}/blob/main/CONTRIBUTING.md`}>
            help to improve the content
          </a>
          .
        </p>
        <p>
          <Rights />
        </p>
        <button type="button" onClick={onClose}>
          Close
        </button>
      </div>
    </div>
  );
}
