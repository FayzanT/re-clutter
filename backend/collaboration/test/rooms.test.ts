import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as Y from "yjs";
import { readDoc } from "../src/blocks.ts";
import { Rooms, type SavedDiagram } from "../src/rooms.ts";

const limits = { maxRooms: 2, maxClientsPerRoom: 2, roomIdleMs: 1000 };

// A saved diagram with one VM node.
const saved = (nodeName: string): SavedDiagram => ({
  name: "Demo",
  document: { engine: "blocks", nodes: [{ id: "n1", type: "vm", position: { x: 0, y: 0 }, data: { name: nodeName, fields: {} } }], edges: [] },
});

// Any object can stand in for a client here.
const client = () => ({});

let rooms: Rooms;

beforeEach(() => {
  vi.useFakeTimers();
  rooms = new Rooms(limits);
});

afterEach(() => {
  rooms.closeAll();
  vi.useRealTimers();
});

describe("join", () => {
  it("creates the room and fills it from the saved copy", () => {
    const room = rooms.join("d1", client(), saved("web"));
    expect(room).not.toBeNull();
    expect(readDoc(room!.doc).document.nodes[0]!.data.name).toBe("web");
    expect(rooms.size).toBe(1);
  });

  it("gives the second person the same room and does not fill it again", () => {
    const first = rooms.join("d1", client(), saved("web"));
    first!.doc.getMap("meta").set("name", "Edited live");
    const second = rooms.join("d1", client(), saved("a different copy"));
    expect(second).toBe(first);
    expect(readDoc(second!.doc)).toMatchObject({ name: "Edited live" });
    expect(readDoc(second!.doc).document.nodes[0]!.data.name).toBe("web");
  });

  it("keeps two diagrams apart", () => {
    const one = rooms.join("d1", client(), saved("one"));
    const two = rooms.join("d2", client(), saved("two"));
    expect(one!.doc).not.toBe(two!.doc);
    one!.doc.getMap("meta").set("name", "changed");
    expect(readDoc(two!.doc).name).toBe("Demo");
  });

  it("gives the server no presence of its own", () => {
    const room = rooms.join("d1", client(), saved("web"));
    expect(room!.awareness.getStates().size).toBe(0);
  });

  it("refuses a new person when the room is full", () => {
    const a = client();
    rooms.join("d1", a, saved("web"));
    rooms.join("d1", client(), saved("web"));
    expect(rooms.join("d1", client(), saved("web"))).toBeNull();
    // Someone already in the room is not refused.
    expect(rooms.join("d1", a, saved("web"))).not.toBeNull();
  });

  it("refuses a new room when the service is full, but not an existing one", () => {
    rooms.join("d1", client(), saved("web"));
    rooms.join("d2", client(), saved("web"));
    expect(rooms.join("d3", client(), saved("web"))).toBeNull();
    expect(rooms.size).toBe(2);
    expect(rooms.join("d1", client(), saved("web"))).not.toBeNull();
  });
});

describe("leave", () => {
  it("keeps the room while someone is still in it", () => {
    const a = client();
    const room = rooms.join("d1", a, saved("web"))!;
    rooms.join("d1", client(), saved("web"));
    rooms.leave(room, a);
    vi.advanceTimersByTime(5000);
    expect(rooms.get("d1")).toBe(room);
  });

  it("drops an empty room after the idle time", () => {
    const a = client();
    const room = rooms.join("d1", a, saved("web"))!;
    rooms.leave(room, a);
    vi.advanceTimersByTime(999);
    expect(rooms.get("d1")).toBe(room);
    vi.advanceTimersByTime(1);
    expect(rooms.get("d1")).toBeUndefined();
    expect(rooms.size).toBe(0);
  });

  it("keeps the room and its edits when someone comes back in time", () => {
    const a = client();
    const room = rooms.join("d1", a, saved("web"))!;
    room.doc.getMap("meta").set("name", "Edited live");
    rooms.leave(room, a);
    vi.advanceTimersByTime(500);
    const again = rooms.join("d1", client(), saved("web"));
    vi.advanceTimersByTime(5000);
    expect(again).toBe(room);
    expect(rooms.get("d1")).toBe(room);
    expect(readDoc(room.doc).name).toBe("Edited live");
  });

  it("gives the next visitor the saved copy after the room was dropped", () => {
    const a = client();
    const room = rooms.join("d1", a, saved("web"))!;
    room.doc.getMap("meta").set("name", "Edited live, never saved");
    rooms.leave(room, a);
    vi.advanceTimersByTime(1000);
    const fresh = rooms.join("d1", client(), saved("web"))!;
    expect(fresh).not.toBe(room);
    expect(readDoc(fresh.doc).name).toBe("Demo");
  });

  it("drops the room at once when the idle time is 0", () => {
    const quick = new Rooms({ ...limits, roomIdleMs: 0 });
    const a = client();
    const room = quick.join("d1", a, saved("web"))!;
    quick.leave(room, a);
    expect(quick.size).toBe(0);
  });

  it("frees a place in the service when a room is dropped", () => {
    const a = client();
    const room = rooms.join("d1", a, saved("web"))!;
    rooms.join("d2", client(), saved("web"));
    rooms.leave(room, a);
    vi.advanceTimersByTime(1000);
    expect(rooms.join("d3", client(), saved("web"))).not.toBeNull();
  });
});

describe("closeAll", () => {
  it("drops every room and stops the timers", () => {
    const a = client();
    const room = rooms.join("d1", a, saved("web"))!;
    rooms.join("d2", client(), saved("web"));
    rooms.leave(room, a);
    rooms.closeAll();
    expect(rooms.size).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("leaving without saving", () => {
  it("drops the room at once when the last person leaves that way", () => {
    const a = client();
    const room = rooms.join("d1", a, saved("web"))!;
    room.doc.getMap("meta").set("name", "Not wanted");
    rooms.leave(room, a, true);
    expect(rooms.size).toBe(0);
    expect(readDoc(rooms.join("d1", client(), saved("web"))!.doc).name).toBe("Demo");
  });

  it("keeps the room, and its changes, while someone else is in it", () => {
    const a = client();
    const b = client();
    const room = rooms.join("d1", a, saved("web"))!;
    rooms.join("d1", b, saved("web"));
    room.doc.getMap("meta").set("name", "Still being edited");
    rooms.leave(room, a, true);
    expect(rooms.get("d1")).toBe(room);
    expect(readDoc(room.doc).name).toBe("Still being edited");
  });
});

describe("a diagram saved another way", () => {
  const at = (nodeName: string, savedAt: number): SavedDiagram => ({ ...saved(nodeName), savedAt });
  const T0 = Date.parse("2026-11-30T12:00:00Z");
  const mark = (room: { doc: { getMap(n: string): { get(k: string): unknown } } }) => room.doc.getMap("meta").get("saved") as { hash: string; by: string | null; at: string };

  it("fills an empty room with nothing unsaved again", () => {
    const a = client();
    const room = rooms.join("d1", a, at("old", T0))!;
    rooms.leave(room, a);
    const next = rooms.join("d1", client(), at("new", T0 + 1000))!;
    expect(next).not.toBe(room);
    expect(readDoc(next.doc).document.nodes[0]!.data.name).toBe("new");
    vi.advanceTimersByTime(limits.roomIdleMs + 1);
    expect(rooms.get("d1")).toBe(next);
  });

  it("keeps a room someone is in, and stops it showing Saved", () => {
    const room = rooms.join("d1", client(), at("old", T0))!;
    expect(rooms.join("d1", client(), at("new", T0 + 1000))).toBe(room);
    expect(readDoc(room.doc).document.nodes[0]!.data.name).toBe("old");
    expect(mark(room)).toEqual({ hash: "", by: null, at: "2026-11-30T12:00:01.000Z" });
  });

  it("keeps an empty room that holds unsaved changes", () => {
    const a = client();
    const room = rooms.join("d1", a, at("old", T0))!;
    room.doc.getMap("meta").set("name", "Not saved yet");
    rooms.leave(room, a);
    expect(rooms.join("d1", client(), at("new", T0 + 1000))).toBe(room);
    expect(readDoc(room.doc).name).toBe("Not saved yet");
  });

  it("is not fooled by a save from the room itself that is not marked yet", () => {
    const room = rooms.join("d1", client(), at("old", T0))!;
    (room.doc.getMap("nodes").get("n1") as { set(k: string, v: unknown): void }).set("name", "new");
    rooms.join("d1", client(), at("new", T0 + 1000));
    expect(mark(room).hash).not.toBe("");
  });

  it("knows the room's own saves", () => {
    const room = rooms.join("d1", client(), at("old", T0))!;
    const own = { hash: "h", by: "user", at: "2026-11-30T12:00:05Z" };
    room.doc.getMap("meta").set("saved", own);
    rooms.join("d1", client(), at("new", T0 + 5000));
    expect(mark(room)).toEqual(own);
  });

  it("fills from the newer save, not from an old copy, when it drops a clean room", () => {
    const a = client();
    const room = rooms.join("d1", a, at("old", T0))!;
    rooms.leave(room, a);
    const next = rooms.join("d1", client(), at("new", T0 + 1000), room.fillId)!;
    expect(next.pending).toBe(false);
    expect(readDoc(next.doc).document.nodes[0]!.data.name).toBe("new");
  });
});

describe("taking a lost room back", () => {
  const at = (nodeName: string, savedAt: number): SavedDiagram => ({ ...saved(nodeName), savedAt });
  const T0 = Date.parse("2026-11-30T12:00:00Z");
  // A room as a browser holds it after the service lost it.
  const lost = (edit: boolean) => {
    const a = client();
    const room = rooms.join("d1", a, at("old", T0))!;
    if (edit) (room.doc.getMap("nodes").get("n1") as Y.Map<unknown>).set("name", "unsaved");
    const copy = Y.encodeStateAsUpdate(room.doc);
    rooms.closeAll();
    return { copy, id: room.fillId };
  };
  const bringBack = (edit: boolean, savedAt: number, nodeName: string) => {
    const { copy, id } = lost(edit);
    const room = rooms.join("d1", client(), at(nodeName, savedAt), id)!;
    expect(room.pending).toBe(true);
    Y.applyUpdate(room.doc, copy);
    return { room, kept: rooms.settle(room) };
  };

  it("keeps the copy when nothing was saved since", () => {
    const { room, kept } = bringBack(true, T0, "old");
    expect(kept).toBe(true);
    expect(readDoc(room.doc).document.nodes[0]!.data.name).toBe("unsaved");
  });

  it("drops a copy with nothing unsaved when the diagram was saved since", () => {
    const { kept } = bringBack(false, T0 + 1000, "new");
    expect(kept).toBe(false);
    expect(rooms.size).toBe(0);
  });

  it("keeps a copy with unsaved work, not shown as saved, when the diagram was saved since", () => {
    const { room, kept } = bringBack(true, T0 + 1000, "new");
    expect(kept).toBe(true);
    expect(room.doc.getMap("meta").get("saved")).toMatchObject({ hash: "" });
  });
});
