import { Account } from "./Account";
import { AnkiActions, AnkiErrors } from "./AnkiActions";
import { DraftButton } from "./DraftDialog";
import { InboxButton } from "./Inbox";
import { Menu } from "./Menu";
import type { Session } from "./lib/api";
import { viewHash } from "./lib/route";
import { messages } from "./lib/messages";
import { LanguageChoice, LanguageMenu } from "./LanguageMenu";

export type NoteScreen = "note" | "graph";

interface Props {
  phone: boolean;
  /** Has the list next to the note, so there is no way back to it. */
  tablet: boolean;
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
  onAbout: () => void;
  onUndo: () => void;
  /** Null for visitors, and where the site has no feedback. */
  onInbox: (() => void) | null;
  /** Null where edits are not in a draft: in the local app. */
  onDraft: (() => void) | null;
}

export function Header({
  phone,
  tablet,
  onTimeline,
  noteId,
  noteScreen,
  onNoteScreen,
  onList,
  session,
  revision,
  allowed,
  onHelp,
  onAbout,
  onUndo,
  onInbox,
  onDraft,
}: Props) {
  const m = messages();
  const visiting = session !== null && !session.can_edit;
  const phoneMenu = (
    <PhoneMenu
      session={session}
      allowed={allowed}
      onAbout={onAbout}
      onUndo={onUndo}
      onInbox={onInbox}
      onDraft={onDraft}
    />
  );
  const mainTitle = (
    <h1>
      <a href={viewHash(visiting, null)} title={m.app.toMain}>
        Ultimate History
      </a>
    </h1>
  );
  if (phone && noteScreen !== null) {
    return (
      <header>
        {tablet ? (
          mainTitle
        ) : (
          <a className="back" href={viewHash(false, null)}>
            <span aria-hidden="true">‹ </span>
            <span className="sr-only">{m.app.backTo}</span>
            {m.list}
          </a>
        )}
        <nav aria-label={m.app.view}>
          {(["note", "graph"] as const).map((screen) => (
            <button
              key={screen}
              type="button"
              aria-pressed={noteScreen === screen}
              onClick={() => {
                onNoteScreen(screen);
              }}
            >
              {screen === "note" ? m.note : m.graph}
            </button>
          ))}
          <a href={viewHash(true, noteId)}>{m.timeline}</a>
        </nav>
        {phoneMenu}
      </header>
    );
  }
  return (
    <header>
      {mainTitle}
      <nav aria-label={m.app.view} title={m.app.switchView}>
        {[false, true].map((timeline) => (
          <a
            key={String(timeline)}
            href={viewHash(timeline, noteId)}
            aria-current={timeline === onTimeline ? "page" : undefined}
            onClick={phone && !timeline ? onList : undefined}
          >
            {timeline ? m.timeline : m.list}
          </a>
        ))}
      </nav>
      {phone ? (
        phoneMenu
      ) : (
        <>
          <span>{revision === null ? "" : m.app.revision(revision)}</span>
          {allowed("sync") && (
            <AnkiActions>
              <AnkiErrors />
            </AnkiActions>
          )}
          {onDraft && <DraftButton onOpen={onDraft} />}
          {onInbox && <InboxButton onOpen={onInbox} />}
          {session?.hosted && <Account session={session} />}
          {session && (
            <button type="button" className="about-button" onClick={onAbout}>
              {m.about}
            </button>
          )}
          <LanguageMenu />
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
  onAbout,
  onUndo,
  onInbox,
  onDraft,
}: Pick<
  Props,
  "session" | "allowed" | "onAbout" | "onUndo" | "onInbox" | "onDraft"
>) {
  const m = messages();
  const account =
    session?.hosted === true && (session.user !== null || session.can_login);
  if (session === null) {
    return null;
  }
  return (
    <Menu label={m.app.menu} title={m.app.menu} icon="☰" chosen={0}>
      {(close) => (
        <div
          className="phone-menu"
          onClick={(e) => {
            if (!(e.target as Element).closest(".language-choice")) {
              close();
            }
          }}
        >
          {allowed("undo") && (
            <button type="button" onClick={onUndo}>
              {m.app.undo}
            </button>
          )}
          {onDraft && <DraftButton onOpen={onDraft} />}
          {onInbox && <InboxButton onOpen={onInbox} />}
          {allowed("sync") && <AnkiActions />}
          {account && <Account session={session} />}
          <button type="button" onClick={onAbout}>
            {m.about}
          </button>
          <LanguageChoice />
        </div>
      )}
    </Menu>
  );
}
