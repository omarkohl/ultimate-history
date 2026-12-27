import { useEffect, useState } from "react";
import { useStore } from "zustand";
import { ConfirmDelete } from "./ConfirmDelete";
import { Dialog } from "./Dialog";
import { Errors } from "./Errors";
import { fieldLabel } from "./lib/editor";
import {
  feedbackStore,
  filterMessages,
  notesOf,
  select,
  type MessageFilter,
} from "./lib/feedback";
import { noteHash } from "./lib/route";
import { MailAddress } from "./Privacy";
import { ReviewForm } from "./ReviewForm";
import { formatDay, messages } from "./lib/messages";

export function InboxButton({ onOpen }: { onOpen: () => void }) {
  const { button } = messages().inbox;
  const count = useStore(
    feedbackStore,
    (s) => s.messages.length + s.reviews.length,
  );
  useEffect(() => {
    void feedbackStore.getState().load();
  }, []);
  return (
    <button type="button" onClick={onOpen}>
      {button} {count > 0 && <strong>{count}</strong>}
    </button>
  );
}

export function InboxDialog({ onClose }: { onClose: () => void }) {
  const texts = messages().inbox;
  const { messages: open, reviews, error } = useStore(feedbackStore);
  const [filter, setFilter] = useState<MessageFilter>({ note: "", text: "" });
  const [chosen, setChosen] = useState<ReadonlySet<number>>(new Set());
  const [last, setLast] = useState<number | null>(null);
  const [confirming, setConfirming] = useState(false);
  useEffect(() => {
    void feedbackStore.getState().load();
  }, []);
  const shown = filterMessages(open, filter);
  const ids = shown.map((m) => m.id);
  // What the filter hides is never deleted, also when it is still selected.
  const selected = ids.filter((id) => chosen.has(id));

  const remove = async () => {
    if (await feedbackStore.getState().close(selected)) {
      setChosen(new Set());
      setLast(null);
    }
    setConfirming(false);
  };

  return (
    <>
      <Dialog title={texts.title} onClose={onClose}>
        <Errors messages={error === null ? [] : [error]} />
        {open.length + reviews.length === 0 && error === null && (
          <p>{texts.none}</p>
        )}
        {reviews.map((review) => (
          <ReviewForm
            key={`${String(review.person)} ${review.version}`}
            review={review}
            onOpen={onClose}
          />
        ))}
        {open.length > 1 && (
          <div className="inbox-tools">
            <search aria-label={texts.filter}>
              <select
                aria-label={texts.note}
                value={filter.note}
                onChange={(e) => {
                  setFilter({ ...filter, note: e.target.value });
                }}
              >
                <option value="">{texts.allNotes}</option>
                {notesOf(open).map((n) => (
                  <option key={n.id} value={n.id}>
                    {n.title} ({n.count})
                  </option>
                ))}
              </select>
              <input
                type="search"
                aria-label={texts.search}
                placeholder={texts.search}
                value={filter.text}
                onChange={(e) => {
                  setFilter({ ...filter, text: e.target.value });
                }}
              />
            </search>
            <p>
              <label title={texts.selectHint}>
                <input
                  type="checkbox"
                  checked={ids.length > 0 && selected.length === ids.length}
                  onChange={(e) => {
                    const on = e.target.checked;
                    setChosen(new Set(on ? [...chosen, ...ids] : []));
                    setLast(null);
                  }}
                />{" "}
                {texts.selectAll}
              </label>
              <button
                type="button"
                className="removes"
                disabled={selected.length === 0}
                onClick={() => {
                  setConfirming(true);
                }}
              >
                {texts.deleteSelected(selected.length)}
              </button>
            </p>
            {shown.length === 0 && <p>{texts.noMatch}</p>}
          </div>
        )}
        <ol className="inbox" aria-label={texts.open}>
          {shown.map((m) => (
            <li key={m.id}>
              <p>
                {open.length > 1 && (
                  <input
                    type="checkbox"
                    aria-label={texts.select}
                    title={texts.selectHint}
                    checked={chosen.has(m.id)}
                    onChange={(e) => {
                      const { shiftKey } = e.nativeEvent as MouseEvent;
                      const from = shiftKey ? last : null;
                      setChosen(
                        select(chosen, ids, m.id, e.target.checked, from),
                      );
                      setLast(m.id);
                    }}
                  />
                )}
                <time dateTime={m.at}>{formatDay(m.at)}</time>
                {m.note_id !== null && (
                  <>
                    {" · "}
                    <a href={noteHash(m.note_id)} onClick={onClose}>
                      {m.note_title}
                      {m.field !== null &&
                        m.note_type !== null &&
                        `, ${fieldLabel(m.field, m.note_type)}`}
                    </a>
                  </>
                )}
              </p>
              <p className="inbox-text">{m.text}</p>
              {m.contact !== "" && (
                <p>
                  {texts.contact} <MailAddress address={m.contact} />
                </p>
              )}
              <button
                type="button"
                title={texts.doneTitle}
                onClick={() => {
                  void feedbackStore.getState().close([m.id]);
                }}
              >
                {texts.done}
              </button>
            </li>
          ))}
        </ol>
        <button type="button" onClick={onClose}>
          {messages().close}
        </button>
      </Dialog>
      {confirming && (
        <ConfirmDelete
          text={texts.confirm(selected.length)}
          errors={[]}
          onConfirm={() => void remove()}
          onClose={() => {
            setConfirming(false);
          }}
        />
      )}
    </>
  );
}
