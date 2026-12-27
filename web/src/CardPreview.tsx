import { useEffect, useState } from "react";
import { useStore } from "zustand";
import { Errors } from "./Errors";
import { useDialogFocus } from "./hooks";
import { ApiError, getCards, type AnkiCards, type Note } from "./lib/api";
import { contentOf, languageStore } from "./lib/language";
import { cycleIndex } from "./lib/focus";
import { messages } from "./lib/messages";

interface Props {
  note: Note;
  title: string;
  onClose: () => void;
}

/** One step is one side: question 1, answer 1, question 2, ... */
export function CardPreview({ note, title, onClose }: Props) {
  const m = messages().cards;
  const language = useStore(languageStore, contentOf);
  const dialog = useDialogFocus();
  const [deck, setDeck] = useState<AnkiCards | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [step, setStep] = useState(0);

  useEffect(() => {
    let open = true;
    getCards(note.id, language).then(
      (cards) => {
        if (open) {
          setDeck(cards);
        }
      },
      (e: unknown) => {
        if (open) {
          const known = e instanceof ApiError ? e.errors : [];
          setErrors(
            known.length > 0
              ? known.map((x) => x.message)
              : [messages().cards.failed],
          );
        }
      },
    );
    return () => {
      open = false;
    };
  }, [note.id, language]);

  const last = (deck?.cards.length ?? 0) * 2 - 1;
  const go = (to: number) => {
    setStep(Math.max(0, Math.min(last, to)));
  };
  // A focused button that gets disabled would swallow the keys: aria-disabled only.
  const at = Math.floor(step / 2);
  const card = deck?.cards[at];
  const side = step % 2 === 0 ? "question" : "answer";

  return (
    <div className="overlay" onClick={onClose}>
      <div
        className="dialog card-preview"
        ref={dialog}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={m.title(title)}
        onClick={(e) => {
          e.stopPropagation();
        }}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === "Escape") {
            onClose();
          } else if (e.key === "ArrowRight") {
            go(step + 1);
          } else if (e.key === "ArrowLeft") {
            go(step - 1);
          } else if (e.key === "Tab") {
            e.preventDefault();
            const buttons = [
              ...e.currentTarget.querySelectorAll<HTMLButtonElement>("button"),
            ];
            const focused = buttons.findIndex(
              (b) => b === document.activeElement,
            );
            buttons[cycleIndex(buttons.length, focused, e.shiftKey)]?.focus();
          }
        }}
      >
        <Errors messages={errors} />
        {deck?.cards.length === 0 && <p>{m.none}</p>}
        {deck && card && (
          <>
            <p aria-live="polite">
              {m.count(at + 1, deck.cards.length)} <strong>{card.name}</strong>{" "}
              ({m[side]})
            </p>
            <iframe
              title={m.card}
              sandbox="allow-same-origin"
              srcDoc={`<!doctype html><style>body{margin:1rem}a{pointer-events:none}${deck.css}</style><body class="card">${card[side]}`}
            />
          </>
        )}
        <div className="card-preview-steps">
          <button
            type="button"
            aria-disabled={step === 0}
            title={m.backTitle}
            onClick={() => {
              go(step - 1);
            }}
          >
            {m.back}
          </button>
          <button
            type="button"
            aria-disabled={step >= last}
            title={m.nextTitle}
            onClick={() => {
              go(step + 1);
            }}
          >
            {side === "question" ? m.showAnswer : m.next}
          </button>
          <button type="button" onClick={onClose}>
            {messages().close}
          </button>
        </div>
      </div>
    </div>
  );
}
