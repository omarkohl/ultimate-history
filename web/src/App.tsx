import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useStore } from "zustand";
import { Help } from "./Help";
import { useExploreLib, useKeymap, useRouteNoteId } from "./hooks";
import { Explore } from "./Explore";
import { NoteDetail } from "./NoteDetail";
import { NewNote } from "./NewNote";
import { NoteList } from "./NoteList";
import { Palette } from "./Palette";
import { StatusBar } from "./StatusBar";
import type { NoteType } from "./lib/api";
import { actionNoteType, isAction, type Action } from "./lib/keymap";
import { buildGraph } from "./lib/graph";
import { filterNotes, stepId } from "./lib/list";
import { noteHash } from "./lib/route";
import type { PaletteAction, PaletteEntry } from "./lib/search";
import { statusStore } from "./lib/status";
import { snapshotStore } from "./lib/store";

const Graph = lazy(() => import("./Graph"));

const TYPES: { type: NoteType; label: string }[] = [
  { type: "person", label: "Persons" },
  { type: "event", label: "Events" },
  { type: "qa", label: "QA" },
  { type: "cloze", label: "Cloze" },
];

const PALETTE_ACTIONS: PaletteAction[] = [
  { id: "help", label: "Show keyboard help" },
  { id: "sync", label: "Sync with Anki (Ctrl+S)" },
  { id: "import-anki", label: "Import Anki edits" },
  ...TYPES.map((t) => ({ id: `type-${t.type}`, label: `Show ${t.label}` })),
];

export function App() {
  const status = useStore(snapshotStore, (s) => s.status);
  const error = useStore(snapshotStore, (s) => s.error);
  const snapshot = useStore(snapshotStore, (s) => s.snapshot);
  const byId = useStore(snapshotStore, (s) => s.byId);
  const byGuid = useStore(snapshotStore, (s) => s.byGuid);
  const byType = useStore(snapshotStore, (s) => s.byType);
  const running = useStore(statusStore, (s) => s.running);
  const routeId = useRouteNoteId();
  const exploreLib = useExploreLib();
  const [type, setType] = useState<NoteType>("person");
  const [text, setText] = useState("");
  const [tag, setTag] = useState("");
  const [creating, setCreating] = useState<NoteType | null>(null);
  const [overlay, setOverlay] = useState<"palette" | "help" | null>(null);
  const [notice, setNotice] = useState({ text: "", n: 0 });
  const filterInput = useRef<HTMLInputElement>(null);
  const focusListNext = useRef(false);

  useEffect(() => {
    const { load, startLive } = snapshotStore.getState();
    void load();
    return startLive();
  }, []);

  const visible = useMemo(
    () => filterNotes(byType[type], { text, tag }),
    [byType, type, text, tag],
  );
  const current = routeId === null ? null : (byId.get(routeId) ?? null);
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
  const tags = useMemo(
    () => [...new Set(byType[type].flatMap((n) => n.tags))].sort(),
    [byType, type],
  );

  const go = useCallback((id: string | null) => {
    if (id !== null) {
      window.location.hash = noteHash(id);
    }
  }, []);

  const run = useCallback(
    (action: Action): boolean => {
      if (action === "cancel") {
        setOverlay(null);
        if (document.activeElement instanceof HTMLElement) {
          document.activeElement.blur();
        }
        return true;
      }
      if (overlay !== null) {
        return false;
      }
      const actionType = actionNoteType(action);
      if (action === "next" || action === "prev") {
        go(stepId(visible, routeId, action === "next" ? 1 : -1));
      } else if (actionType !== null) {
        setType(actionType);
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
        filterInput.current?.focus();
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
    [go, overlay, routeId, type, visible],
  );
  useKeymap(run);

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
        setType(picked);
      } else if (entry.id === "help") {
        setOverlay("help");
      }
    }
  };

  return (
    <div className="app">
      <header>
        <h1>Ultimate History</h1>
        <nav aria-label="Note type">
          {TYPES.map((t, i) => (
            <button
              key={t.type}
              type="button"
              aria-pressed={t.type === type}
              onClick={() => {
                setType(t.type);
              }}
            >
              {i + 1} {t.label} ({byType[t.type].length})
            </button>
          ))}
        </nav>
        <a href="#/explore/flow">Explore</a>
        <span>{snapshot ? `Revision ${String(snapshot.revision)}` : ""}</span>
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
      {(status === "idle" || status === "loading") && <p>Loading...</p>}
      {status === "ready" && exploreLib !== null && (
        <main className="explore-main">
          <Explore
            lib={exploreLib}
            notes={snapshot?.notes ?? []}
            relations={snapshot?.relations ?? []}
            onOpen={go}
          />
        </main>
      )}
      {status === "ready" && exploreLib === null && (
        <main>
          <section aria-label="List">
            <input
              ref={filterInput}
              aria-label="Filter text"
              placeholder="Filter (/)"
              value={text}
              onChange={(e) => {
                setText(e.target.value);
              }}
            />
            <input
              aria-label="Filter tag"
              placeholder="Tag"
              list="tags"
              value={tag}
              onChange={(e) => {
                setTag(e.target.value);
              }}
            />
            <datalist id="tags">
              {tags.map((t) => (
                <option key={t} value={t} />
              ))}
            </datalist>
            <NoteList notes={visible} currentId={routeId} />
          </section>
          <section aria-label="Detail">
            {creating !== null ? (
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
          <aside aria-label="Graph">
            {current !== null && creating === null && (
              <Suspense fallback={<p>Loading graph...</p>}>
                <Graph
                  key={current.guid}
                  guid={current.guid}
                  graph={graph}
                  onOpen={go}
                />
              </Suspense>
            )}
          </aside>
        </main>
      )}
      {notice.text !== "" && (
        <p key={notice.n} role="status">
          {notice.text}
        </p>
      )}
      <StatusBar />
      {overlay === "palette" && (
        <Palette
          notes={snapshot?.notes ?? []}
          actions={PALETTE_ACTIONS}
          onPick={pick}
          onClose={() => {
            setOverlay(null);
          }}
        />
      )}
      {overlay === "help" && (
        <Help
          onClose={() => {
            setOverlay(null);
          }}
        />
      )}
    </div>
  );
}
