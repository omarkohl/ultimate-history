import { useDialogFocus } from "./hooks";
import { languageStore } from "./lib/language";
import { messages } from "./lib/messages";
import { Rich } from "./Rich";

const REPOSITORY = "https://github.com/omarkohl/ultimate-history";

const LICENSE = "https://creativecommons.org/licenses/by-sa/4.0/";

const DECKS = {
  en: "https://ankiweb.net/shared/info/1816180599",
  de: "https://ankiweb.net/shared/info/276109397",
  es: "https://ankiweb.net/shared/info/339058990",
  pt: "https://ankiweb.net/shared/info/427613789",
};

const link = (href: string) =>
  function Link(content: string) {
    return <a href={href}>{content}</a>;
  };

interface Props {
  onClose: () => void;
  /** Null where the site has no feedback. */
  onFeedback: (() => void) | null;
  onPrivacy: (() => void) | null;
  /** Empty if the app does not run from a release. */
  version: string;
}

export function AboutDialog({
  onClose,
  onFeedback,
  onPrivacy,
  version,
}: Props) {
  const dialog = useDialogFocus();
  const m = messages().aboutPage;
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
        <h2 id="about-title">{m.title}</h2>
        <p>
          <Rich
            text={m.intro}
            parts={{ home: link("https://ultimatehistory.org/") }}
          />
        </p>
        <h3>{m.look}</h3>
        <p>
          <Rich text={m.lookText} />
        </p>
        <h3>{m.learn}</h3>
        <p>
          <Rich
            text={m.learnText}
            parts={{
              anki: link("https://apps.ankiweb.net/"),
              deck: link(DECKS[languageStore.getState().ui]),
            }}
          />
        </p>
        <h3>{m.mistake}</h3>
        <p>
          {onFeedback && (
            <Rich
              text={m.tellUs}
              parts={{
                tell: (content) => (
                  <button type="button" className="link" onClick={onFeedback}>
                    {content}
                  </button>
                ),
              }}
            />
          )}
          <Rich
            text={m.openSource}
            parts={{
              issues: link(`${REPOSITORY}/issues`),
              help: link("https://ultimatehistory.org/docs/contribute/"),
            }}
          />
        </p>
        <p>
          <Rich
            text={m.rights}
            parts={{ code: link(REPOSITORY), license: link(LICENSE) }}
          />{" "}
          {onPrivacy && (
            <button type="button" className="link" onClick={onPrivacy}>
              {messages().privacy}
            </button>
          )}
        </p>
        <div className="about-end">
          <button type="button" onClick={onClose}>
            {messages().close}
          </button>
          <span>
            {version === "" ? (
              m.development
            ) : (
              <a href={`${REPOSITORY}/releases/tag/app/v${version}`}>
                {m.version(version)}
              </a>
            )}
          </span>
        </div>
      </div>
    </div>
  );
}
