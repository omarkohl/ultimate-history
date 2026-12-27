import {
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  type ComponentProps,
} from "react";
import { Errors } from "./Errors";
import { Field } from "./Field";
import { TOUCH, useMedia } from "./hooks";
import type { ApiErrorItem } from "./lib/api";
import {
  ACCEPT,
  acceptPaste,
  clipboardImage,
  droppedImage,
  needsSource,
} from "./lib/picture";
import { createPictureActions } from "./lib/picture-actions";
import { snapshotStore } from "./lib/store";

const actions = createPictureActions(snapshotStore);

type Props = Pick<ComponentProps<typeof Field>, "note" | "onLost"> & {
  onSaveField: ComponentProps<typeof Field>["onSave"];
};

export function Picture({ note, onSaveField, onLost }: Props) {
  const [errors, setErrors] = useState<ApiErrorItem[]>([]);
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const [bust, setBust] = useState(0);
  const chooser = useRef<HTMLInputElement>(null);
  const choose = useRef<HTMLButtonElement>(null);
  const uploading = useRef(false);
  const touch = useMedia(TOUCH);

  const upload = async (file: File) => {
    if (uploading.current) {
      return;
    }
    uploading.current = true;
    setBusy(true);
    setErrors([]);
    const outcome = await actions.setPicture(note, file);
    uploading.current = false;
    setBusy(false);
    if (outcome.ok) {
      setBust((n) => n + 1);
    } else {
      setErrors(outcome.errors);
    }
  };

  const remove = async () => {
    setErrors([]);
    const outcome = await actions.removePicture(note);
    if (outcome.ok) {
      choose.current?.focus();
    } else {
      setErrors(outcome.errors);
    }
  };

  const paste = useEffectEvent((e: ClipboardEvent) => {
    const target = e.target instanceof HTMLElement ? e.target : null;
    const file = acceptPaste({
      image: clipboardImage(e.clipboardData?.items ?? []),
      types: e.clipboardData?.types ?? [],
      targetEditable:
        target?.closest("input, textarea, [contenteditable]") != null,
      dialogOpen: document.querySelector('[aria-modal="true"]') !== null,
    });
    if (file) {
      e.preventDefault();
      void upload(file);
    }
  });

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      paste(e);
    };
    document.addEventListener("paste", onPaste);
    return () => {
      document.removeEventListener("paste", onPaste);
    };
  }, []);

  return (
    <section
      className={over ? "picture drop-over" : "picture"}
      aria-label="Picture"
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => {
        setOver(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        const file = droppedImage(e.dataTransfer.files);
        if (file) {
          void upload(file);
        }
      }}
    >
      {note.picture ? (
        <img
          src={`/media/${encodeURIComponent(note.picture)}?v=${note.version}-${String(bust)}`}
          alt={note.picture_alt}
        />
      ) : (
        <p>
          {touch
            ? "No picture."
            : "No picture. Drop an image here, choose a file or paste with Ctrl+V."}
        </p>
      )}
      <p>
        <input
          ref={chooser}
          type="file"
          accept={ACCEPT}
          hidden
          aria-label="Picture file"
          onChange={(e) => {
            const file = e.target.files?.[0];
            e.target.value = "";
            if (file) {
              void upload(file);
            }
          }}
        />
        <button
          ref={choose}
          type="button"
          disabled={busy}
          onClick={() => chooser.current?.click()}
        >
          {note.picture ? "Replace picture" : "Choose picture"}
        </button>{" "}
        {note.picture && (
          <button type="button" disabled={busy} onClick={() => void remove()}>
            Remove picture
          </button>
        )}
      </p>
      {busy && <p role="status">Uploading…</p>}
      <Errors messages={errors.map((e) => e.message)} />
      {note.picture && (
        <dl>
          <div>
            <Field
              onComment={null}
              note={note}
              field="picture_alt"
              onSave={onSaveField}
              onLost={onLost}
            />
          </div>
        </dl>
      )}
      {needsSource(note) && (
        <p role="status" className="reminder">
          Fill in Source &amp; license for this picture.
        </p>
      )}
    </section>
  );
}
