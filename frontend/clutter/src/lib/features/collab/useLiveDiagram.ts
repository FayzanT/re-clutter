"use client";

// useLiveDiagram joins a building-block diagram's live room and mirrors the
// editor's canvas to it (COLLAB_FRONTEND_GUIDE rules, backend/collaboration/README.md).
//
// The editor keeps its canvas in its own React state, as it always has. This
// hook:
//   - waits for the first sync, never fills the room itself, then draws the
//     room's diagram on the canvas;
//   - after each local change, writes only what changed (writeDoc.ts), at most
//     every DRAG_MS while a block is dragged, and always the final position;
//   - draws other people's changes, keeping this browser's selection and any
//     block it is dragging (mirror.ts);
//   - shares who is here, and lists the others (presence.ts);
//   - knows whether the room matches the last save (meta.saved.hash), and keeps
//     the diagram as it was at that moment for the deploy panel;
//   - undoes only this browser's own edits.
// With live sync off, refused or never connected, it does nothing and the
// editor works alone, exactly as before, for the rest of the page visit.

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { WebsocketProvider } from "y-websocket";
import * as Y from "yjs";
import { fromBlocksDocument, toBlocksDocument, type BlockEdge, type BlockNode } from "../diagram/blocksDocument";
import { closeAction, collabUrl, FIRST_SYNC_MS, LEFT_WITHOUT_SAVING, NO_FIRST_SYNC, ROOM_RESET, ROOM_RESET_ALONE, type LiveState } from "./connection";
import { mergeEdges, mergeName, mergeNodes } from "./mirror";
import { localPresence, peersFrom, type Peer } from "./presence";
import { laterSave, mayMark } from "./saveOrder";
import { EDGES, META, NODES, readSavedMark, readShared, roomIdOf, savedHash, type SavedMark } from "./sharedDoc";
import { applyChanges, LOCAL, writeWhole, type Diagram } from "./writeDoc";

// At most one position write per DRAG_MS while a block is dragged.
const DRAG_MS = 50;

// SAVING is the origin of what a save writes: the diagram it saves and
// meta.saved. Undo does not track it, so Undo never "unsaves".
const SAVING = { origin: "save" } as const;

export type LiveCanvas = {
  nodes: BlockNode[];
  edges: BlockEdge[];
  name: string;
  setNodes: (f: (cur: BlockNode[]) => BlockNode[]) => void;
  setEdges: (f: (cur: BlockEdge[]) => BlockEdge[]) => void;
  setName: (f: (cur: string) => string) => void;
};

// A saved diagram with the mark it matched.
export type SavedDiagram = Diagram & { mark: SavedMark };

export type LiveDiagram = {
  state: LiveState;
  // True while the room is in use: the shared document is the source of truth.
  live: boolean;
  // True while waiting for the first sync: the canvas must not be edited yet.
  waiting: boolean;
  peers: Peer[];
  // Whether the room matches the last save; null when not live or not known yet.
  dirty: boolean | null;
  // The diagram as it was when it last matched the last save, for the deploy panel.
  savedDiagram: SavedDiagram | null;
  saved: SavedMark | null;
  undo: () => void;
  redo: () => void;
  // Ends the current undo step, so the next edit is a step of its own.
  stopCapturing: () => void;
  // A save: beforeSave writes the diagram into the room and returns its
  // hash; afterSave marks the room saved with that hash and the database's
  // time for the save (saveOrder.ts), unless a later save is already marked.
  beforeSave: (target: Diagram) => Promise<string | null>;
  afterSave: (hash: string, at: string) => void;
  // Leaves the room for good, telling the service the changes are not wanted.
  // With nobody else here, the room goes back to the last save.
  leaveWithoutSaving: () => void;
};

// The signed-in user: undefined while still loading, null when signed out.
type Me = { userId: string; displayName: string } | null | undefined;

export function useLiveDiagram(opts: {
  diagramId: string;
  projectId: string;
  me: Me;
  enabled: boolean;
  // Whether this screen can save: false on the read-only view.
  canSave: boolean;
  canvas: LiveCanvas;
}): LiveDiagram {
  const { diagramId, projectId, me, enabled, canSave, canvas } = opts;
  const url = enabled ? collabUrl(process.env.NEXT_PUBLIC_COLLAB_URL) : null;

  const [state, setState] = useState<LiveState>(() => (url ? { kind: "connecting" } : { kind: "off" }));
  const [peers, setPeers] = useState<Peer[]>([]);
  const [hashes, setHashes] = useState<{ current: string | null; saved: SavedMark | null }>({ current: null, saved: null });
  const [savedDiagram, setSavedDiagram] = useState<SavedDiagram | null>(null);
  // Counts the rooms joined: a new one when the old one was reset.
  const [joins, setJoins] = useState(0);
  const canSaveNow = useRef(canSave);

  // The latest canvas, read by the listeners below. A layout effect, so it
  // is current before any network message can be handled after a render.
  const latest = useRef(canvas);
  useLayoutEffect(() => {
    latest.current = canvas;
  });

  const room = useRef<{ ydoc: Y.Doc; undo: Y.UndoManager; leave: (code: number) => void } | null>(null);
  // What this browser last read from or wrote to the room, in saved form:
  // the "before" of the next local change.
  const base = useRef<Diagram | null>(null);
  // This browser's last save, so that if another browser's older save is
  // marked over it (two saves crossing), this one puts the newer mark back.
  const ownSave = useRef<SavedMark | null>(null);
  // The room's mark when this browser's save was sent (saveOrder.ts).
  const markAtSend = useRef<SavedMark | null>(null);
  const lastWrite = useRef(0);
  // Tells the room again whether this screen can save.
  const presence = useRef<(() => void) | null>(null);
  // What this browser held of a reset room with nothing unsaved, until the new
  // room is drawn: edits made meanwhile are told apart by it.
  const carry = useRef<Diagram | null>(null);
  const dragTimer = useRef<number | null>(null);

  const formOf = (c: LiveCanvas): Diagram => ({ name: c.name, document: toBlocksDocument(c.nodes, c.edges) });

  // flush writes the canvas's changes since base into the room.
  const flush = useCallback(() => {
    if (dragTimer.current !== null) {
      window.clearTimeout(dragTimer.current);
      dragTimer.current = null;
    }
    const r = room.current;
    const before = base.current;
    if (!r || !before) return;
    const after = formOf(latest.current);
    applyChanges(r.ydoc, before, after, LOCAL);
    base.current = after;
    lastWrite.current = Date.now();
  }, []);

  // Join the room. One provider and one document per diagram and user; both
  // are destroyed on unmount (React runs this twice in development).
  const userId = me?.userId ?? null;
  const displayName = me?.displayName ?? "";
  const signedOut = me === null;
  useEffect(() => {
    if (!url || signedOut) return;
    if (!userId) return;
    const ydoc = new Y.Doc();
    const undo = new Y.UndoManager([ydoc.getMap(NODES), ydoc.getMap(EDGES), ydoc.getMap(META)], { trackedOrigins: new Set([LOCAL]) });
    // The cookie carries the login; the token never goes in the URL.
    const provider = new WebsocketProvider(url, diagramId, ydoc, { params: { projectId }, disableBc: true });
    let synced = false;
    let stopped = false;
    let pending = false;
    // Whether the room as this browser has it is known to hold nothing unsaved.
    let clean = false;
    // Hashes are worked out asynchronously; only the newest one counts.
    let seq = 0;
    setState({ kind: "connecting" });

    const stop = (reason: string) => {
      stopped = true;
      provider.disconnect();
      room.current = null;
      base.current = null;
      setPeers([]);
      setState({ kind: "alone", reason });
    };

    const leave = (code: number) => {
      stopped = true;
      provider.shouldConnect = false;
      provider.ws?.close(code);
    };

    // Draw the room on the canvas, and work out whether it is saved.
    //
    // The canvas and base must move together, or a write would compare a
    // canvas older than base and undo someone's edit. So the redraw renders
    // at once (flushSync), with base already moved, and writes happen in a
    // layout effect, in the same task as the render that caused them. An
    // edit made here but not yet rendered when the redraw comes is kept by
    // the three-way merge (mirror.ts), and the redraw's own render writes it.
    const draw = () => {
      pending = false;
      if (stopped) return;
      if (base.current) flush();
      const prev = base.current ?? carry.current;
      carry.current = null;
      const shared = readShared(ydoc);
      const rebuilt = fromBlocksDocument(shared.document);
      base.current = { name: shared.name, document: toBlocksDocument(rebuilt.nodes, rebuilt.edges) };
      const c = latest.current;
      flushSync(() => {
        c.setNodes((cur) => mergeNodes(cur, rebuilt.nodes, prev?.document ?? null));
        c.setEdges((cur) => mergeEdges(cur, rebuilt.edges, prev?.document ?? null));
        c.setName((cur) => mergeName(cur, shared.name, prev?.name ?? null));
      });
      void track(shared);
    };
    const track = async (shared: Diagram) => {
      const mine = ++seq;
      const current = await savedHash(shared.name, shared.document);
      if (stopped || mine !== seq) return;
      // Two saves crossed and an older one was marked over this browser's
      // newer save: put the newer mark back. The browser with the older save
      // never does this, so the room settles on the latest save.
      const own = ownSave.current;
      const marked = readSavedMark(ydoc);
      if (own?.at && marked?.hash !== own.hash && laterSave(marked, own.at)) {
        ydoc.transact(() => ydoc.getMap(META).set("saved", own), SAVING);
      }
      const mark = readSavedMark(ydoc);
      setHashes({ current, saved: mark });
      clean = mark?.hash === current;
      if (mark && mark.hash === current) setSavedDiagram({ ...shared, mark });
    };

    const onUpdate = (_u: Uint8Array, origin: unknown) => {
      if (!synced || stopped) return;
      clean = false;
      if (origin === LOCAL || origin === SAVING) {
        // The canvas already shows it; only the saved state can change.
        void track(readShared(ydoc));
        return;
      }
      // Batch a burst of remote updates into one redraw.
      if (!pending) {
        pending = true;
        queueMicrotask(draw);
      }
    };
    ydoc.on("update", onUpdate);

    const firstSync = window.setTimeout(() => {
      if (!synced && !stopped) stop(NO_FIRST_SYNC);
    }, FIRST_SYNC_MS);

    provider.on("sync", (isSynced: boolean) => {
      if (stopped || !isSynced) return;
      if (!synced) {
        synced = true;
        window.clearTimeout(firstSync);
        room.current = { ydoc, undo, leave };
        draw();
      }
      // Named on every reconnect, so a service that lost the room takes it back
      // from this copy instead of starting another (rooms.ts in the service).
      const id = roomIdOf(ydoc);
      if (id !== null) provider.params = { projectId, room: String(id) };
      setState({ kind: "live" });
    });
    provider.on("status", ({ status }) => {
      if (stopped || !synced) return;
      if (status === "disconnected") setState((s) => (s.kind === "reconnecting" ? s : { kind: "reconnecting", reason: null }));
    });
    provider.on("connection-close", (event) => {
      if (stopped) return;
      if (event?.code === ROOM_RESET) {
        // Another room took this one's place. With nothing unsaved, join it with
        // a new copy; otherwise keep the canvas, and say so.
        if (!clean || !base.current) stop(ROOM_RESET_ALONE);
        else {
          carry.current = base.current;
          stop("");
          setJoins((n) => n + 1);
        }
        return;
      }
      const action = closeAction(event?.code);
      if (action.stop) stop(action.reason);
      else if (synced) setState({ kind: "reconnecting", reason: action.reason });
    });

    provider.awareness.setLocalState(localPresence({ userId, displayName }, canSaveNow.current));
    const onAwareness = () => {
      if (!stopped) setPeers(peersFrom(provider.awareness.getStates() as Map<number, Record<string, unknown>>, ydoc.clientID));
    };
    provider.awareness.on("change", onAwareness);
    const sayCanSave = () => provider.awareness.setLocalStateField("canSave", canSaveNow.current);
    presence.current = sayCanSave;

    return () => {
      stopped = true;
      window.clearTimeout(firstSync);
      if (dragTimer.current !== null) window.clearTimeout(dragTimer.current);
      dragTimer.current = null;
      provider.awareness.off("change", onAwareness);
      presence.current = null;
      ydoc.off("update", onUpdate);
      room.current = null;
      base.current = null;
      ownSave.current = null;
      undo.destroy();
      provider.destroy();
      ydoc.destroy();
    };
  }, [url, signedOut, userId, displayName, diagramId, projectId, flush, joins]);

  useEffect(() => {
    canSaveNow.current = canSave;
    presence.current?.();
  }, [canSave]);

  // After each local change, write it: at once, or at most every DRAG_MS
  // while a block is dragged. The drag's end always writes, since the
  // dragged block's position then differs from what was last written, or the
  // timer below catches it. A layout effect: see draw.
  useLayoutEffect(() => {
    if (!room.current || !base.current) return;
    const dragging = canvas.nodes.some((n) => n.dragging);
    const wait = DRAG_MS - (Date.now() - lastWrite.current);
    if (!dragging || wait <= 0) {
      flush();
      return;
    }
    if (dragTimer.current === null) {
      dragTimer.current = window.setTimeout(() => {
        dragTimer.current = null;
        flush();
      }, wait);
    }
  }, [canvas.nodes, canvas.edges, canvas.name, flush]);

  const undo = useCallback(() => {
    flush();
    room.current?.undo.undo();
  }, [flush]);
  const redo = useCallback(() => {
    flush();
    room.current?.undo.redo();
  }, [flush]);
  const stopCapturing = useCallback(() => room.current?.undo.stopCapturing(), []);

  const beforeSave = useCallback(
    async (target: Diagram) => {
      const r = room.current;
      if (!r) return null;
      flush();
      writeWhole(r.ydoc, target, SAVING);
      base.current = target;
      markAtSend.current = readSavedMark(r.ydoc);
      return savedHash(target.name, target.document);
    },
    [flush],
  );
  const afterSave = useCallback(
    (hash: string, at: string) => {
      const r = room.current;
      if (!r || !userId) return;
      const mark: SavedMark = { hash, by: userId, at };
      ownSave.current = mark;
      if (!mayMark(readSavedMark(r.ydoc), markAtSend.current, at)) return;
      r.ydoc.transact(() => r.ydoc.getMap(META).set("saved", mark), SAVING);
    },
    [userId],
  );

  const leaveWithoutSaving = useCallback(() => room.current?.leave(LEFT_WITHOUT_SAVING), []);

  const live = state.kind === "live" || state.kind === "reconnecting";
  // Signed out: the service would refuse with 4401, so do not ask it.
  const shown: LiveState = url && signedOut ? { kind: "alone", reason: "Sign in again to keep editing live." } : state;
  return {
    state: shown,
    live,
    waiting: shown.kind === "connecting",
    peers: live ? peers : [],
    dirty: live && hashes.current ? hashes.current !== hashes.saved?.hash : null,
    savedDiagram: live ? savedDiagram : null,
    saved: live ? hashes.saved : null,
    undo,
    redo,
    stopCapturing,
    beforeSave,
    afterSave,
    leaveWithoutSaving,
  };
}
