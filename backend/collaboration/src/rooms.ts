// Keeps one room per diagram. A room holds the shared document and who is in it.
// A room is filled from the saved copy once, by the server, when it is created.
// An empty room is dropped after a short wait. The next visitor then gets the
// last saved copy again.
// The exception: a browser that was in a room the service lost (a restart, or
// everyone away too long) names that room when it reconnects. If no other room
// took its place, the room is made again from that browser's copy, so nothing
// unsaved is lost. Two rooms are never merged.

import { Awareness } from "y-protocols/awareness";
import * as Y from "yjs";
import { fillDoc, holds, markSavedElsewhere, markedAt, matchesMark, readRoomId, writeRoomId } from "./blocks.ts";
import type { Config } from "./config.ts";

export interface SavedDiagram {
  document: unknown;
  name: string;
  // When it was saved, in ms since 1970. Null or missing if unknown.
  savedAt?: number | null;
}

export interface Room {
  id: string;
  doc: Y.Doc;
  // Presence: who is here. It is shared live and never saved.
  awareness: Awareness;
  clients: Set<object>;
  // The Yjs client id that filled the document. Every copy of this room holds
  // its changes, so a copy without them is of another room.
  fillId: number;
  // True while a returning browser's copy is awaited. The document is empty.
  pending: boolean;
  // The saved copy as the last one to join found it.
  saved: SavedDiagram;
  // The newest save this room knows of, in ms since 1970.
  savedAt: number | null;
}

type Limits = Pick<Config, "maxRooms" | "maxClientsPerRoom" | "roomIdleMs">;

export class Rooms {
  private limits: Limits;
  private rooms = new Map<string, Room>();
  // Timers for empty rooms that are waiting to be dropped.
  private idleTimers = new Map<string, NodeJS.Timeout>();

  constructor(limits: Limits) {
    this.limits = limits;
  }

  get size(): number {
    return this.rooms.size;
  }

  get(id: string): Room | undefined {
    return this.rooms.get(id);
  }

  // Add a client to a diagram's room. Creates the room if it does not exist.
  // Returns null if the room or the service is full.
  // This has no "await" in it, so two people joining at the same moment
  // can never create two rooms or fill one room twice.
  // "resume" is the id of the room the client's copy is from, or null.
  join(id: string, client: object, saved: SavedDiagram, resume: number | null = null): Room | null {
    let room = this.rooms.get(id);
    if (room && !room.pending) {
      room = this.followSave(room, saved);
      // Dropped for a newer save: the new room is filled from that save, never
      // from an old copy.
      if (!room) resume = null;
    }
    if (room) {
      if (room.clients.size >= this.limits.maxClientsPerRoom && !room.clients.has(client)) return null;
    } else {
      if (this.rooms.size >= this.limits.maxRooms) return null;
      room = this.create(id, saved, resume);
    }

    // Someone is here again, so stop the drop timer.
    const timer = this.idleTimers.get(id);
    if (timer) {
      clearTimeout(timer);
      this.idleTimers.delete(id);
    }
    room.saved = saved;
    room.clients.add(client);
    return room;
  }

  // Is the room being brought back by someone, for a client without its copy?
  notReady(id: string, resume: number | null): boolean {
    const room = this.rooms.get(id);
    return !!room?.pending && room.fillId !== resume;
  }

  // Called when a client of a room sent changes: is the copy of a pending room
  // here now? Returns false when the copy must not be used: it holds nothing
  // unsaved, and the diagram was saved elsewhere since. The room is then dropped,
  // and its clients must be closed with roomReset.
  settle(room: Room): boolean {
    if (!room.pending) return true;
    const found = readRoomId(room.doc);
    if (found?.id !== room.fillId || !Y.decodeStateVector(Y.encodeStateVector(room.doc)).has(room.fillId)) return true;
    room.pending = false;
    room.savedAt = found.savedAt;
    if (this.isBehind(room, room.saved) && matchesMark(room.doc) && !holds(room.doc, room.saved.document, room.saved.name)) {
      this.drop(room);
      return false;
    }
    this.followSave(room, room.saved);
    return true;
  }

  // Is this saved copy newer than any save the room knows of?
  private isBehind(room: Room, saved: SavedDiagram): boolean {
    return (saved.savedAt ?? 0) > Math.max(room.savedAt ?? 0, markedAt(room.doc) ?? 0);
  }

  // The diagram can be saved another way while its room is open: by someone
  // editing alone, or straight through A's API. An empty room with nothing
  // unsaved is dropped, so the caller fills a new one. Any other room keeps its
  // content, and stops showing "Saved".
  private followSave(room: Room, saved: SavedDiagram): Room | undefined {
    const at = saved.savedAt ?? null;
    if (at === null || !this.isBehind(room, saved)) return room;
    if (room.clients.size === 0 && matchesMark(room.doc)) {
      const timer = this.idleTimers.get(room.id);
      if (timer) clearTimeout(timer);
      this.idleTimers.delete(room.id);
      this.drop(room);
      return undefined;
    }
    room.savedAt = at;
    // A save from this room whose mark is still on its way: nothing to note.
    if (holds(room.doc, saved.document, saved.name)) return room;
    markSavedElsewhere(room.doc, at);
    return room;
  }

  // Remove a client. If the room is now empty, drop it after the idle time, or
  // at once if the last client left without saving (discard).
  leave(room: Room, client: object, discard = false): void {
    room.clients.delete(client);
    if (room.clients.size > 0 || this.rooms.get(room.id) !== room) return;
    if (this.limits.roomIdleMs === 0 || discard || room.pending) {
      this.drop(room);
      return;
    }
    if (this.idleTimers.has(room.id)) return;
    const timer = setTimeout(() => {
      this.idleTimers.delete(room.id);
      if (room.clients.size === 0) this.drop(room);
    }, this.limits.roomIdleMs);
    this.idleTimers.set(room.id, timer);
  }

  // Drop every room. Used when the service stops.
  closeAll(): void {
    for (const timer of this.idleTimers.values()) clearTimeout(timer);
    this.idleTimers.clear();
    for (const room of [...this.rooms.values()]) this.drop(room);
  }

  private create(id: string, saved: SavedDiagram, resume: number | null): Room {
    const doc = new Y.Doc();
    const savedAt = saved.savedAt ?? null;
    if (resume === null) {
      fillDoc(doc, saved.document, saved.name);
      writeRoomId(doc, { id: doc.clientID, savedAt });
    }
    const awareness = new Awareness(doc);
    // The server is not a person, so it has no presence of its own.
    awareness.setLocalState(null);
    const room: Room = { id, doc, awareness, clients: new Set(), fillId: resume ?? doc.clientID, pending: resume !== null, saved, savedAt };
    this.rooms.set(id, room);
    return room;
  }

  private drop(room: Room): void {
    this.rooms.delete(room.id);
    room.awareness.destroy();
    room.doc.destroy();
  }
}
