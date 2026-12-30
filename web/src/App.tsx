import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { flushSync } from "react-dom";
import { useStore } from "zustand";
import { AboutDialog } from "./About";
import { AnkiErrors } from "./AnkiActions";
import { DraftBar } from "./DraftBar";
import { DraftDialog } from "./DraftDialog";
import { FeedbackForm } from "./FeedbackForm";
import { FilterBar } from "./FilterBar";
import { Graph } from "./Graph";
import { Header } from "./Header";
import { HeadToggle } from "./HeadToggle";
import { Help } from "./Help";
import {
  PHONE,
  TABLET,
  saveScrollPlace,
  useKeymap,
  useLanguage,
  useMedia,
  useRoute,
  useScrollPlace,
} from "./hooks";
import { Timeline } from "./Timeline";
import { NoteDetail } from "./NoteDetail";
import { NewNote } from "./NewNote";
import { InboxDialog } from "./Inbox";
import { NoteView } from "./NoteView";
import { PrivacyDialog } from "./Privacy";
import { NoteList } from "./NoteList";
import { PanelToggle } from "./PanelToggle";
import { Palette } from "./Palette";
import { RulerSwitch } from "./RulerSwitch";
import { Splitter } from "./Splitter";
import { StatusProblems } from "./StatusProblems";
import type { Note, NoteType, Relation } from "./lib/api";
import { actionNoteType, isAction, type Action } from "./lib/keymap";
import {
  filterContext,
  filterNotes,
  isFiltered,
  NOTE_TYPES,
  toggled,
} from "./lib/filter";
import { buildGraph } from "./lib/graph";
import { stepId } from "./lib/list";
import type { Panel } from "./lib/panels";
import { viewHash } from "./lib/route";
import { namedPeriods } from "./lib/periods";
import { THIS_YEAR } from "./lib/spans";
import type { PaletteAction, PaletteEntry } from "./lib/search";
import { allows, sessionStore } from "./lib/session";
import { statusStore } from "./lib/status";
import { snapshotStore } from "./lib/store";
import { titleOf } from "./lib/text";
import { setFilter, viewStore } from "./lib/view";
import { panelStore } from "./panel-store";
import { messages } from "./lib/messages";
import {
  localizeNotes,
  localizeRelations,
  translatedOf,
  withoutEnglish,
} from "./lib/content";
import { tagNames } from "./lib/tags";
import { isOfNote } from "./lib/gaps";
import { firstOther, type Language } from "./lib/language";
import { translationStore, withTranslationGaps } from "./lib/translations";

function paletteActions(): PaletteAction[] {
  const { palette, types } = messages();
  return [
    { id: "help", label: palette.help },
    { id: "timeline", label: palette.timeline },
    { id: "sync", label: palette.sync },
    ...NOTE_TYPES.map((t) => ({
      id: `type-${t}`,
      label: palette.onlyType(types[t]),
    })),
  ];
}

const TIMELINE_ACTIONS = new Set<Action>([
  "palette",
  "help",
  "sync",
  "undo",
  "filter",
  "timeline",
  "type-person",
  "type-event",
  "type-qa",
  "type-cloze",
  "type-period",
]);

const CLOSED_WIDTH = "2.4rem";
const NONE_CLOSED: Panel[] = [];
const NO_RELATIONS: Relation[] = [];

function placeOf(
  onTimeline: boolean,
  creating: NoteType | null,
  current: Note | null,
): string | null {
  const m = messages();
  return onTimeline
    ? m.timeline
    : creating !== null
      ? m.newNote[creating]
      : current && titleOf(current);
}

export function App() {
  const m = messages();
  const status = useStore(snapshotStore, (s) => s.status);
  const error = useStore(snapshotStore, (s) => s.error);
  const snapshot = useStore(snapshotStore, (s) => s.snapshot);
  const englishByGuid = useStore(snapshotStore, (s) => s.byGuid);
  const byType = useStore(snapshotStore, (s) => s.byType);
  const session = useStore(sessionStore, (s) => s.session);
  const canEdit = session?.can_edit === true;
  const canPublish = session?.can_publish === true;
  const language = useLanguage();
  const translated = language === "en" ? null : language;
  const report = useStore(translationStore);
  const [translator, setTranslator] = useState<{
    open: boolean;
    language: Language;
  }>({ open: false, language: firstOther(language) });
  const { onTimeline, noteId: routeId } = useRoute();
  const listWidth = useStore(panelStore, (s) => s.list);
  const graphWidth = useStore(panelStore, (s) => s.graph);
  const phone = useMedia(PHONE);
  const [timeBar, setTimeBar] = useState<HTMLElement | null>(null);
  const tablet = useMedia(TABLET);
  const savedClosed = useStore(panelStore, (s) => s.closed);
  /** A phone shows one panel at a time, so none of them is closed. */
  const closed = phone ? NONE_CLOSED : savedClosed;
  const savedSmallHead = useStore(panelStore, (s) => s.smallHead);
  const ready = status === "ready" && session !== null;
  const smallHead = ready && phone && onTimeline && savedSmallHead;
  const [graphShown, setGraphShown] = useState(false);
  const filter = useStore(viewStore, (s) => s.filter);
  const [creating, setCreating] = useState<{
    type: NoteType;
    about: Note | null;
  } | null>(null);
  const [overlay, setOverlay] = useState<
    | "palette"
    | "help"
    | "about"
    | "privacy"
    | "feedback"
    | "inbox"
    | "draft"
    | null
  >(null);
  const [part, setPart] = useState<string | null>(null);
  const [notice, setNotice] = useState({ text: "", n: 0 });
  const focusListNext = useRef(false);

  useEffect(() => {
    void snapshotStore.getState().load();
    void sessionStore.getState().load();
  }, []);
  useEffect(
    () => (canEdit ? snapshotStore.getState().startLive() : undefined),
    [canEdit],
  );
  useEffect(
    () =>
      statusStore.subscribe(({ outcome }, before) => {
        if (outcome?.errors.length === 0 && outcome !== before.outcome) {
          setNotice((old) => ({
            text: messages().app.syncDone,
            n: old.n + 1,
          }));
        }
      }),
    [],
  );
  const visiting = session !== null && !canEdit;
  useEffect(() => {
    if (visiting && ["", "#", "#/"].includes(window.location.hash)) {
      window.location.replace(viewHash(true, null));
    }
  }, [visiting]);
  const allowed = useCallback(
    (action: string) => session !== null && allows(session, action),
    [session],
  );

  const notes = useMemo(
    () =>
      localizeNotes(
        NOTE_TYPES.flatMap((type) => byType[type]),
        language,
      ),
    [byType, language],
  );
  const byGuid = useMemo(() => new Map(notes.map((n) => [n.guid, n])), [notes]);
  const byId = useMemo(() => new Map(notes.map((n) => [n.id, n])), [notes]);
  const original = snapshot?.relations ?? NO_RELATIONS;
  const relations = useMemo(
    () => localizeRelations(original, byGuid, language),
    [original, byGuid, language],
  );
  /** Names in the language of the notes, descriptions as they are stored. */
  const editable = useMemo(
    () => localizeRelations(original, byGuid, language, false),
    [original, byGuid, language],
  );
  const names = useMemo(
    () => tagNames(snapshot?.tags ?? [], language),
    [snapshot?.tags, language],
  );
  const filtersTranslations = filter.gap !== null && !isOfNote(filter.gap);
  const reportFor = !canEdit
    ? null
    : translator.open || filtersTranslations
      ? translatedOf(translator.language, language)
      : translated;
  const revision = snapshot?.revision;
  useEffect(() => {
    if (revision !== undefined) {
      void translationStore.getState().load(reportFor);
    }
  }, [reportFor, revision]);
  const { missing, old } = report;
  const untold = useMemo(
    () => withoutEnglish([...englishByGuid.values()], original),
    [englishByGuid, original],
  );
  const context = useMemo(() => {
    const found = filterContext(notes, relations, THIS_YEAR);
    return {
      ...found,
      gaps: withTranslationGaps(found.gaps, { missing, old, untold }),
    };
  }, [notes, relations, missing, old, untold]);
  const periods = useMemo(
    () => namedPeriods(notes, THIS_YEAR, names),
    [notes, names],
  );
  const visible = useMemo(
    () => filterNotes(notes, filter, context),
    [notes, filter, context],
  );
  const current = routeId === null ? null : (byId.get(routeId) ?? null);
  const place = placeOf(onTimeline, creating?.type ?? null, current);
  useEffect(() => {
    document.title = place ? `${place} – Ultimate History` : "Ultimate History";
  }, [place]);
  const [seenId, setSeenId] = useState<string | null>(null);
  if ((current?.id ?? null) !== seenId) {
    setSeenId(current?.id ?? null);
    setCreating(null);
    if (current === null) {
      setGraphShown(false);
    }
  }
  const screen =
    creating !== null
      ? "note"
      : current === null
        ? "list"
        : graphShown
          ? "graph"
          : "note";
  const detail = useRef<HTMLElement>(null);
  useScrollPlace(
    detail,
    onTimeline || creating !== null ? null : (current?.id ?? null),
  );
  useEffect(() => {
    if (notice.text === "") {
      return;
    }
    const timer = setTimeout(() => {
      setNotice((old) => ({ ...old, text: "" }));
    }, 5000);
    return () => {
      clearTimeout(timer);
    };
  }, [notice]);
  useEffect(() => {
    if (focusListNext.current && current === null) {
      focusListNext.current = false;
      document.querySelector<HTMLElement>(".note-list a")?.focus();
    }
  });
  const graph = useMemo(
    () => buildGraph(notes, relations, THIS_YEAR),
    [notes, relations],
  );
  const go = useCallback((id: string | null) => {
    if (id !== null) {
      window.location.hash = viewHash(false, id);
    }
  }, []);

  const toggleTimeline = useCallback(() => {
    window.location.hash = viewHash(!onTimeline, routeId);
  }, [onTimeline, routeId]);

  const toggleType = (type: NoteType) => {
    const { filter: f } = viewStore.getState();
    setFilter({ ...f, types: toggled(f.types, type) });
  };

  const newNote = useCallback(() => {
    const [only, ...more] = viewStore.getState().filter.types;
    setCreating({
      type:
        only !== undefined && more.length === 0
          ? only
          : (current?.type ?? "person"),
      about: null,
    });
  }, [current]);

  const run = useCallback(
    (action: Action): boolean => {
      if (action === "cancel") {
        setOverlay(null);
        const active = document.activeElement;
        if (overlay === null && onTimeline && !active?.matches("input")) {
          window.location.replace(viewHash(true, null));
        }
        if (active instanceof HTMLElement) {
          active.blur();
        }
        return true;
      }
      if (overlay !== null || !allowed(action)) {
        return false;
      }
      if (onTimeline && !TIMELINE_ACTIONS.has(action)) {
        return false;
      }
      const actionType = actionNoteType(action);
      if (action === "next" || action === "prev") {
        go(stepId(visible, routeId, action === "next" ? 1 : -1));
      } else if (actionType !== null) {
        toggleType(actionType);
      } else if (action === "palette") {
        setOverlay("palette");
      } else if (action === "help") {
        setOverlay("help");
      } else if (action === "sync") {
        void statusStore.getState().run();
      } else if (action === "undo") {
        void snapshotStore
          .getState()
          .undo()
          .then((outcome) => {
            const text =
              outcome === null
                ? messages().app.nothingToUndo
                : outcome.ok
                  ? messages().app.undone
                  : messages().app.undoRefused(
                      outcome.errors.map((e) => e.message).join("; "),
                    );
            setNotice((old) => ({ text, n: old.n + 1 }));
          });
      } else if (action === "filter") {
        if (smallHead) {
          flushSync(panelStore.getState().toggleHead);
        }
        document.querySelector<HTMLElement>("[data-filter]")?.focus();
      } else if (action === "timeline") {
        toggleTimeline();
      } else if (action === "new-note") {
        newNote();
      } else if (action === "add-relation") {
        document.querySelector<HTMLElement>("[data-add-relation]")?.focus();
      } else if (action === "graph") {
        setGraphShown(true);
        if (closed.includes("graph")) {
          panelStore.getState().toggle("graph");
        }
        requestAnimationFrame(() => {
          document.querySelector<HTMLElement>("[data-graph]")?.focus();
        });
      } else if (action === "toggle-list") {
        if (!phone) {
          panelStore.getState().toggle("list");
        }
      } else if (action === "toggle-graph") {
        if (phone) {
          setGraphShown(!graphShown);
        } else {
          panelStore.getState().toggle("graph");
        }
      } else if (action === "toggle-anki") {
        document.activeElement
          ?.closest("[data-relation]")
          ?.querySelector<HTMLElement>("button[aria-pressed]")
          ?.click();
      } else if (action === "edit") {
        const active = document.activeElement;
        const target =
          active instanceof HTMLElement &&
          (active.dataset.field ?? active.dataset.edit)
            ? active
            : document.querySelector<HTMLElement>("[data-field]");
        target?.click();
      } else {
        return false;
      }
      return true;
    },
    [
      allowed,
      closed,
      graphShown,
      phone,
      onTimeline,
      go,
      overlay,
      routeId,
      newNote,
      smallHead,
      toggleTimeline,
      visible,
    ],
  );
  useKeymap(run);

  const pick = (entry: PaletteEntry) => {
    setOverlay(null);
    if (entry.kind === "note") {
      window.location.hash = viewHash(onTimeline, entry.id);
    } else if (entry.id === "sync") {
      void statusStore.getState().run();
    } else if (isAction(entry.id)) {
      const picked = actionNoteType(entry.id);
      if (picked !== null) {
        toggleType(picked);
      } else if (entry.id === "help") {
        setOverlay("help");
      } else if (entry.id === "timeline") {
        toggleTimeline();
      }
    }
  };

  const openAbout = () => {
    setOverlay("about");
  };
  const privacy = session?.privacy ?? null;
  const open = (dialog: "privacy" | "inbox") =>
    privacy === null
      ? null
      : () => {
          setOverlay(dialog);
        };
  const sendFeedback =
    privacy === null
      ? null
      : (about: string | null) => {
          setPart(about);
          setOverlay("feedback");
        };
  const openDraft =
    canEdit && session.hosted
      ? () => {
          setOverlay("draft");
        }
      : null;
  const closeOverlay = () => {
    setOverlay(null);
  };

  return (
    <>
      <div className="app">
        {!smallHead && (
          <Header
            phone={phone}
            tablet={tablet}
            onTimeline={onTimeline}
            noteId={routeId}
            noteScreen={
              screen === "list" || onTimeline || creating !== null
                ? null
                : screen
            }
            onNoteScreen={(next) => {
              setGraphShown(next === "graph");
            }}
            onList={() => {
              setCreating(null);
            }}
            session={session}
            revision={snapshot && canEdit ? snapshot.revision : null}
            allowed={allowed}
            onHelp={() => {
              setOverlay("help");
            }}
            onAbout={openAbout}
            onInbox={canPublish ? open("inbox") : null}
            onDraft={openDraft}
            onUndo={() => {
              run("undo");
            }}
          />
        )}
        {openDraft && !smallHead && (
          <DraftBar canPublish={canPublish} onOpen={openDraft} />
        )}
        {canPublish && <StatusProblems />}
        {phone && allowed("sync") && <AnkiErrors />}
        {error !== null && (
          <p role="alert">
            {error}{" "}
            <button
              type="button"
              onClick={() => {
                void snapshotStore.getState().load();
              }}
            >
              {m.retry}
            </button>
          </p>
        )}
        {!ready && status !== "error" && <p>{m.loading}</p>}
        {ready && onTimeline && (
          <div
            className={smallHead ? "time-bar is-small" : "time-bar"}
            ref={setTimeBar}
          >
            {smallHead && isFiltered(filter) && (
              <span
                className="gap-badge"
                title={m.filter.status(visible.length, notes.length)}
              >
                {m.filter.of(visible.length, notes.length)}
              </span>
            )}
            {phone && <HeadToggle small={smallHead} />}
          </div>
        )}
        {ready && (
          <FilterBar
            notes={notes}
            context={context}
            periods={periods}
            filter={filter}
            shown={visible.length}
            curating={canEdit}
            tagNames={names}
            translated={reportFor !== null}
            hidden={
              smallHead ||
              (phone && !tablet && !onTimeline && screen !== "list")
            }
            onChange={setFilter}
          >
            {onTimeline && <RulerSwitch />}
          </FilterBar>
        )}
        {ready && onTimeline && timeBar && (
          <main className="timeline-main">
            <Timeline
              bar={timeBar}
              notes={notes}
              relations={relations}
              context={context}
              periods={periods}
              filter={filter}
              selected={current}
              curating={canEdit}
            />
          </main>
        )}
        {ready && !onTimeline && (
          <main
            data-screen={screen}
            style={
              {
                "--list": closed.includes("list")
                  ? CLOSED_WIDTH
                  : `min(${String(listWidth)}px, 30vw)`,
                "--graph": closed.includes("graph")
                  ? CLOSED_WIDTH
                  : `min(${String(graphWidth)}px, 55vw)`,
              } as CSSProperties
            }
          >
            <section
              aria-label={m.list}
              data-panel="list"
              className={closed.includes("list") ? "is-closed" : undefined}
            >
              <div className="list-head">
                {!phone && <PanelToggle panel="list" label={m.list} />}
                {!closed.includes("list") && (
                  <>
                    <span>{m.app.notes(visible.length)}</span>
                    {allowed("new-note") && (
                      <button
                        type="button"
                        title={m.app.newTitle}
                        onClick={newNote}
                      >
                        {m.app.newButton}
                      </button>
                    )}
                  </>
                )}
              </div>
              {!closed.includes("list") && (
                <NoteList notes={visible} currentId={routeId} />
              )}
            </section>
            {closed.includes("list") ? (
              <div />
            ) : (
              <Splitter panel="list" label={m.app.resizeList} side="left" />
            )}
            <section
              aria-label={m.app.detail}
              data-panel="detail"
              ref={detail}
              onScrollEnd={saveScrollPlace}
            >
              {!canEdit ? (
                <NoteView
                  note={current}
                  relations={relations}
                  tagNames={names}
                  byGuid={byGuid}
                  onFeedback={sendFeedback}
                />
              ) : creating !== null ? (
                <NewNote
                  key={creating.type}
                  type={creating.type}
                  about={creating.about}
                  onType={(type) => {
                    setCreating({ ...creating, type });
                  }}
                  vocabulary={snapshot?.tags ?? []}
                  names={names}
                  onCreated={(guid) => {
                    setCreating(null);
                    const created = snapshotStore.getState().byGuid.get(guid);
                    if (created && creating.about === null) {
                      go(created.id);
                    }
                  }}
                  onCancel={() => {
                    setCreating(null);
                  }}
                />
              ) : (
                <NoteDetail
                  key={current?.id}
                  note={current && (englishByGuid.get(current.guid) ?? current)}
                  title={current ? titleOf(current) : ""}
                  tagNames={names}
                  translating={{
                    ...translator,
                    old,
                    onChange: (change) => {
                      setTranslator((now) => ({ ...now, ...change }));
                    },
                  }}
                  vocabulary={snapshot?.tags ?? []}
                  incoming={
                    relations.filter((r) => r.target_guid === current?.guid)
                      .length
                  }
                  notes={notes}
                  relations={editable}
                  byGuid={byGuid}
                  onFeedback={sendFeedback}
                  onNewCard={(type) => {
                    setCreating({ type, about: current });
                  }}
                  onLost={(text) => {
                    setNotice((old) => ({ text, n: old.n + 1 }));
                  }}
                  onDeleted={() => {
                    window.location.hash = "#/";
                    requestAnimationFrame(() => {
                      document
                        .querySelector<HTMLElement>(".note-list a")
                        ?.focus();
                    });
                  }}
                />
              )}
            </section>
            {closed.includes("graph") ? (
              <div />
            ) : (
              <Splitter panel="graph" label={m.app.resizeGraph} side="right" />
            )}
            <aside
              aria-label={m.graph}
              data-panel="graph"
              className={closed.includes("graph") ? "is-closed" : undefined}
            >
              {!phone && <PanelToggle panel="graph" label={m.relations} />}
              {!closed.includes("graph") &&
                current !== null &&
                creating === null && (
                  <Graph key={current.guid} guid={current.guid} graph={graph} />
                )}
            </aside>
          </main>
        )}
        {notice.text !== "" && (
          <p key={notice.n} role="status">
            {notice.text}
          </p>
        )}
        {overlay === "palette" && (
          <Palette
            notes={notes}
            actions={paletteActions().filter((a) => allowed(a.id))}
            onPick={pick}
            onClose={() => {
              setOverlay(null);
            }}
          />
        )}
        {overlay === "about" && (
          <AboutDialog
            onClose={closeOverlay}
            onFeedback={
              sendFeedback &&
              (() => {
                sendFeedback(null);
              })
            }
            onPrivacy={open("privacy")}
            version={session?.version ?? ""}
          />
        )}
        {overlay === "privacy" && privacy && (
          <PrivacyDialog privacy={privacy} onClose={closeOverlay} />
        )}
        {overlay === "feedback" && privacy && (
          <FeedbackForm
            about={onTimeline ? null : current}
            initialPart={part}
            privacy={privacy}
            onClose={closeOverlay}
          />
        )}
        {overlay === "draft" && (
          <DraftDialog canPublish={canPublish} onClose={closeOverlay} />
        )}
        {overlay === "inbox" && <InboxDialog onClose={closeOverlay} />}
        {overlay === "help" && (
          <Help
            allowed={allowed}
            onClose={() => {
              setOverlay(null);
            }}
          />
        )}
      </div>
    </>
  );
}
