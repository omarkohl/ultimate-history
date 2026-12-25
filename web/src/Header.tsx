import { Account } from "./Account";
import { AnkiActions, AnkiErrors } from "./AnkiActions";
import { Menu } from "./Menu";
import type { Session } from "./lib/api";
import { viewHash } from "./lib/route";

export type NoteScreen = "note" | "graph";

interface Props {
  phone: boolean;
  onTimeline: boolean;
  noteId: string | null;
  /** What a phone shows of the open note; null on the other screens. */
  noteScreen: NoteScreen | null;
  onNoteScreen: (screen: NoteScreen) => void;
  /** On a phone, "List" also leaves the form for a new note. */
  onList: () => void;
  session: Session | null;
  revision: number | null;
  allowed: (action: string) => boolean;
  onHelp: () => void;
  onUndo: () => void;
}

export function Header({
  phone,
  onTimeline,
  noteId,
  noteScreen,
  onNoteScreen,
  onList,
  session,
  revision,
  allowed,
  onHelp,
  onUndo,
}: Props) {
  const visiting = session !== null && !session.can_edit;
  if (phone && noteScreen !== null) {
    return (
      <header>
        <a className="back" href={viewHash(false, null)}>
          <span aria-hidden="true">‹ </span>
          <span className="sr-only">Back to the </span>List
        </a>
        <nav aria-label="View">
          {(["note", "graph"] as const).map((screen) => (
            <button
              key={screen}
              type="button"
              aria-pressed={noteScreen === screen}
              onClick={() => {
                onNoteScreen(screen);
              }}
            >
              {screen === "note" ? "Note" : "Graph"}
            </button>
          ))}
          <a href={viewHash(true, noteId)}>Timeline</a>
        </nav>
        <PhoneMenu session={session} allowed={allowed} onUndo={onUndo} />
      </header>
    );
  }
  return (
    <header>
      <h1>
        <a href={viewHash(visiting, null)} title="Go to the main page">
          Ultimate History
        </a>
      </h1>
      <nav aria-label="View" title="Switch the view (v)">
        {[false, true].map((timeline) => (
          <a
            key={String(timeline)}
            href={viewHash(timeline, noteId)}
            aria-current={timeline === onTimeline ? "page" : undefined}
            onClick={phone && !timeline ? onList : undefined}
          >
            {timeline ? "Timeline" : "List"}
          </a>
        ))}
      </nav>
      {phone ? (
        <PhoneMenu session={session} allowed={allowed} onUndo={onUndo} />
      ) : (
        <>
          <span>{revision === null ? "" : `Revision ${String(revision)}`}</span>
          {allowed("sync") && (
            <AnkiActions>
              <AnkiErrors />
            </AnkiActions>
          )}
          {session?.hosted && <Account session={session} />}
          <button type="button" onClick={onHelp}>
            ?
          </button>
        </>
      )}
    </header>
  );
}

function PhoneMenu({
  session,
  allowed,
  onUndo,
}: Pick<Props, "session" | "allowed" | "onUndo">) {
  const account =
    session?.hosted === true && (session.user !== null || session.can_login);
  if (!account && !allowed("undo") && !allowed("sync")) {
    return null;
  }
  return (
    <Menu label="Menu" title="Menu" icon="☰" chosen={0}>
      {(close) => (
        <div className="phone-menu" onClick={close}>
          {allowed("undo") && (
            <button type="button" onClick={onUndo}>
              Undo last change
            </button>
          )}
          {allowed("sync") && <AnkiActions />}
          {account && <Account session={session} />}
        </div>
      )}
    </Menu>
  );
}
