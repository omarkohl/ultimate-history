import { messages } from "./lib/messages";

interface Props {
  /** The name of the field. */
  label: string;
  onClick: () => void;
}

export const CommentButton = ({ label, onClick }: Props) => (
  <button
    type="button"
    className="comment-button"
    aria-label={messages().commentOn(label)}
    title={messages().commentOn(label)}
    onClick={onClick}
  >
    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true">
      <path d="M2 2.5h12v8.5H7l-3 3v-3H2z" />
    </svg>
  </button>
);
