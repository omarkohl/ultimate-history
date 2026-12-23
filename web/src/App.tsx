import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { useStore } from "zustand";
import { Account } from "./Account";
import { FilterBox } from "./FilterBox";
import { chipsOf, FilterStatus } from "./FilterStatus";
import { Graph } from "./Graph";
import { Help } from "./Help";
import { useExploring, useKeymap, useRouteNoteId } from "./hooks";
import { Explore } from "./Explore";
import { NoteDetail } from "./NoteDetail";
import { NewNote } from "./NewNote";
import { NoteView } from "./NoteView";
import { NoteList } from "./NoteList";
import { Palette } from "./Palette";
import { Splitter } from "./Splitter";
import { StatusBar } from "./StatusBar";
import type { NoteType } from "./lib/api";
import { actionNoteType, isAction, type Action } from "./lib/keymap";
import { exploreStore, isExploreFiltered } from "./lib/explore";
import { buildGraph } from "./lib/graph";
import { filterNotes, isFiltered, NO_FILTER, stepId } from "./lib/list";
import { EXPLORE_HASH, noteHash } from "./lib/route";
import type { PaletteAction, PaletteEntry } from "./lib/search";
import { allows, sessionStore } from "./lib/session";
import { statusStore } from "./lib/status";
import { snapshotStore } from "./lib/store";
import { tagGroups } from "./lib/tags";
import { titleOf } from "./lib/text";
import { panelStore } from "./panel-store";

const TYPES: { type: NoteType; label: string }[] = [
  { type: "person", label: "Persons" },
  { type: "event", label: "Events" },
  { type: "qa", label: "QA" },
  { type: "cloze", label: "Cloze" },
];

const PALETTE_ACTIONS: PaletteAction[] = [
  { id: "help", label: "Show keyboard help" },
  { id: "explore", label: "Switch between time axis and editor (v)" },
  { id: "sync", label: "Sync with Anki (Ctrl+S)" },
  { id: "import-anki", label: "Import Anki edits" },
  ...TYPES.map((t) => ({ id: `type-${t.type}`, label: `Show ${t.label}` })),
];

const EXPLORE_ACTIONS = new Set<Action>([
  "palette",
  "help",
  "sync",
  "undo",
  "filter",
  "explore",
  "type-person",
  "type-event",
  "type-qa",
  "type-cloze",
]);

export function App() {
  const status = useStore(snapshotStore, (s) => s.status);
  const error = useStore(snapshotStore, (s) => s.error);
  const snapshot = useStore(snapshotStore, (s) => s.snapshot);
  const byId = useStore(snapshotStore, (s) => s.byId);
  const byGuid = useStore(snapshotStore, (s) => s.byGuid);
  const byType = useStore(snapshotStore, (s) => s.byType);
  const session = useStore(sessionStore, (s) => s.session);
  const canEdit = session?.can_edit === true;
  const running = useStore(statusStore, (s) => s.running);
  const routeId = useRouteNoteId();
  const exploring = useExploring();
  const listWidth = useStore(panelStore, (s) => s.list);
  const graphWidth = useStore(panelStore, (s) => s.graph);
  const [type, setType] = useState<NoteType>("person");
  const [filter, setFilter] = useState(NO_FILTER);
  const [creating, setCreating] = useState<NoteType | null>(null);
  const [overlay, setOverlay] = useState<"palette" | "help" | null>(null);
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
  const visiting = session !== null && !canEdit;
  useEffect(() => {
    if (visiting && ["", "#", "#/"].includes(window.location.hash)) {
      window.location.replace(EXPLORE_HASH);
    }
  }, [visiting]);
  const allowed = useCallback(
    (action: string) => session !== null && allows(session, action),
    [session],
  );

  const visible = useMemo(
    () => filterNotes(byType[type], filter),
    [byType, type, filter],
  );
  const filtered = isFiltered(filter);
  const exploreFiltered = useStore(exploreStore, (s) =>
    isExploreFiltered(s.filter),
  );
  const tabCount = (t: NoteType) => {
    const all = String(byType[t].length);
    return filtered
      ? `${String(filterNotes(byType[t], filter).length)} of ${all}`
      : all;
  };
  const current = routeId === null ? null : (byId.get(routeId) ?? null);
  const context = exploring
    ? "Explore"
    : creating !== null
      ? `New ${creating}`
      : current && titleOf(current);
  useEffect(() => {
    document.title = context
      ? `${context} – Ultimate History`
      : "Ultimate History";
  }, [context]);
  const [seenId, setSeenId] = useState<string | null>(null);
  if ((current?.id ?? null) !== seenId) {
    setSeenId(current?.id ?? null);
    setCreating(null);
    if (current) {
      setType(current.type);
    }
  }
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
    () => buildGraph(snapshot?.notes ?? [], snapshot?.relations ?? []),
    [snapshot],
  );
  const tags = useMemo(() => tagGroups(byType[type]), [byType, type]);

  const go = useCallback((id: string | null) => {
    if (id !== null) {
      window.location.hash = noteHash(id);
    }
  }, []);

  const showType = useCallback(
    (next: NoteType) => {
      setType(next);
      if (exploring) {
        window.location.hash = "#/";
      }
    },
    [exploring],
  );

  const toggleExplore = useCallback(() => {
    if (exploring) {
      const last = exploreStore.getState().focus;
      const note = last === null ? undefined : byGuid.get(last);
      window.location.hash = note ? noteHash(note.id) : "#/";
    } else {
      if (current) {
        exploreStore.setState({ focus: current.guid });
      }
      window.location.hash = EXPLORE_HASH;
    }
  }, [exploring, byGuid, current]);

  const run = useCallback(
    (action: Action): boolean => {
      if (action === "cancel") {
        setOverlay(null);
        if (document.activeElement instanceof HTMLElement) {
          document.activeElement.blur();
        }
        return true;
      }
      if (overlay !== null || !allowed(action)) {
        return false;
      }
      if (exploring && !EXPLORE_ACTIONS.has(action)) {
        return false;
      }
      const actionType = actionNoteType(action);
      if (action === "next" || action === "prev") {
        go(stepId(visible, routeId, action === "next" ? 1 : -1));
      } else if (actionType !== null) {
        showType(actionType);
      } else if (action === "palette") {
        setOverlay("palette");
      } else if (action === "help") {
        setOverlay("help");
      } else if (action === "sync") {
        void statusStore.getState().run("sync");
      } else if (action === "undo") {
        void snapshotStore
          .getState()
          .undo()
          .then((outcome) => {
            const text =
              outcome === null
                ? "Nothing to undo"
                : outcome.ok
                  ? "Undone"
                  : `Undo refused: ${outcome.errors.map((e) => e.message).join("; ")}`;
            setNotice((old) => ({ text, n: old.n + 1 }));
          });
      } else if (action === "filter") {
        document.querySelector<HTMLElement>("[data-filter]")?.focus();
      } else if (action === "explore") {
        toggleExplore();
      } else if (action === "new-note") {
        setCreating(type);
      } else if (action === "add-relation") {
        document.querySelector<HTMLElement>("[data-add-relation]")?.focus();
      } else if (action === "graph") {
        document.querySelector<HTMLElement>("[data-graph]")?.focus();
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
      exploring,
      go,
      overlay,
      routeId,
      showType,
      toggleExplore,
      type,
      visible,
    ],
  );
  useKeymap(run);

  const ready = status === "ready" && session !== null;

  const pick = (entry: PaletteEntry) => {
    setOverlay(null);
    if (entry.kind === "note") {
      const note = byId.get(entry.id);
      if (note) {
        setType(note.type);
        go(note.id);
      }
    } else if (entry.id === "sync" || entry.id === "import-anki") {
      void statusStore.getState().run(entry.id);
    } else if (isAction(entry.id)) {
      const picked = actionNoteType(entry.id);
      if (picked !== null) {
        showType(picked);
      } else if (entry.id === "help") {
        setOverlay("help");
      } else if (entry.id === "explore") {
        toggleExplore();
      }
    }
  };

  return (
    <div className="app">
      <header>
        <h1>
          <a href={visiting ? EXPLORE_HASH : "#/"} title="Go to the main page">
            Ultimate History
          </a>
        </h1>
        <nav aria-label="Note type">
          {TYPES.map((t, i) => (
            <button
              key={t.type}
              type="button"
              aria-pressed={!exploring && t.type === type}
              onClick={() => {
                showType(t.type);
              }}
            >
              {i + 1} {t.label} ({tabCount(t.type)})
            </button>
          ))}
        </nav>
        <a
          href={EXPLORE_HASH}
          aria-current={exploring ? "true" : undefined}
          onClick={(e) => {
            if (!exploring && !(e.ctrlKey || e.metaKey || e.shiftKey)) {
              e.preventDefault();
              toggleExplore();
            }
          }}
        >
          Explore
          {exploreFiltered && (
            <small className="filter-mark" title="A filter hides notes there">
              filtered
            </small>
          )}
        </a>
        <span>
          {snapshot && canEdit ? `Revision ${String(snapshot.revision)}` : ""}
        </span>
        {allowed("sync") && (
          <>
            <button
              type="button"
              aria-disabled={running !== null}
              onClick={() => {
                void statusStore.getState().run("sync");
              }}
            >
              Sync
            </button>
            <button
              type="button"
              aria-disabled={running !== null}
              onClick={() => {
                void statusStore.getState().run("import-anki");
              }}
            >
              Import Anki edits
            </button>
          </>
        )}
        {session?.hosted && <Account session={session} />}
        <button
          type="button"
          onClick={() => {
            setOverlay("help");
          }}
        >
          ?
        </button>
      </header>
      {error !== null && (
        <p role="alert">
          {error}{" "}
          <button
            type="button"
            onClick={() => {
              void snapshotStore.getState().load();
            }}
          >
            Retry
          </button>
        </p>
      )}
      {!ready && status !== "error" && <p>Loading...</p>}
      {ready && exploring && (
        <main className="explore-main">
          <Explore
            notes={snapshot?.notes ?? []}
            relations={snapshot?.relations ?? []}
            curating={canEdit}
            onOpen={go}
          />
        </main>
      )}
      {ready && !exploring && (
        <main
          style={
            {
              "--list": `${String(listWidth)}px`,
              "--graph": `${String(graphWidth)}px`,
            } as CSSProperties
          }
        >
          <section aria-label="List">
            <div className="list-head">
              <FilterBox
                filter={filter}
                groups={tags}
                shown={visible.length}
                onChange={setFilter}
              />
              {filtered && (
                <FilterStatus
                  shown={visible.length}
                  total={byType[type].length}
                  chips={chipsOf(filter, setFilter)}
                  onClear={() => {
                    setFilter(NO_FILTER);
                  }}
                />
              )}
            </div>
            <NoteList notes={visible} currentId={routeId} />
          </section>
          <Splitter panel="list" label="Resize the list" side="left" />
          <section aria-label="Detail">
            {!canEdit ? (
              <NoteView
                note={current}
                relations={snapshot?.relations ?? []}
                byGuid={byGuid}
              />
            ) : creating !== null ? (
              <NewNote
                type={creating}
                vocabulary={snapshot?.tags ?? []}
                onCreated={(guid) => {
                  setCreating(null);
                  const created = snapshotStore.getState().byGuid.get(guid);
                  if (created) {
                    setType(created.type);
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
                note={current}
                vocabulary={snapshot?.tags ?? []}
                incoming={
                  snapshot?.relations.filter(
                    (r) => r.target_guid === current?.guid,
                  ).length ?? 0
                }
                notes={snapshot?.notes ?? []}
                relations={snapshot?.relations ?? []}
                byGuid={byGuid}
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
          <Splitter panel="graph" label="Resize the graph" side="right" />
          <aside aria-label="Graph">
            {current !== null && creating === null && (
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
      {canEdit && <StatusBar />}
      {overlay === "palette" && (
        <Palette
          notes={snapshot?.notes ?? []}
          actions={PALETTE_ACTIONS.filter((a) => allowed(a.id))}
          onPick={pick}
          onClose={() => {
            setOverlay(null);
          }}
        />
      )}
      {overlay === "help" && (
        <Help
          allowed={allowed}
          onClose={() => {
            setOverlay(null);
          }}
        />
      )}
    </div>
  );
}
