import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { fromBlocksDocument, toBlocksDocument, type BlockEdge, type BlockNode, type BlocksDocument } from "../diagram/blocksDocument";
import { LEFT_WITHOUT_SAVING, ROOM_RESET } from "./connection";
import { editorDirty, leaveWarning, restoreRemoved } from "./editorBridge";
import { mergeEdges, mergeNodes } from "./mirror";
import { compareTimes, laterSave, mayMark, savedAtOf } from "./saveOrder";

describe("editorDirty: Saved is never shown before the room's answer is known", () => {
  it("uses the editor's own check while the live answer is not known", () => {
    expect(editorDirty({ live: true, dirty: null }, true)).toBe(true);
    expect(editorDirty({ live: true, dirty: null }, false)).toBe(false);
  });

  it("uses the room's answer once it is known", () => {
    expect(editorDirty({ live: true, dirty: false }, true)).toBe(false);
    expect(editorDirty({ live: true, dirty: true }, false)).toBe(true);
  });

  it("uses the editor's own check when not live", () => {
    expect(editorDirty({ live: false, dirty: null }, true)).toBe(true);
    expect(editorDirty({ live: false, dirty: false }, true)).toBe(true);
  });
});

describe("restoreRemoved: the removal toast's Undo while live", () => {
  const block = (id: string, extra: Partial<BlockNode> = {}): BlockNode => ({
    id,
    type: "block",
    position: { x: 10, y: 20 },
    data: { kind: "vm", name: id, fields: { size: "small" } },
    ...extra,
  });
  const box = (id: string): BlockNode => ({ id, type: "network-box", position: { x: 100, y: 100 }, width: 260, height: 160, data: { kind: "network", name: id, fields: {} } });
  const line = (id: string, source: string, target: string): BlockEdge => ({ id, source, target });

  const before = {
    nodes: [box("net"), block("vm", { parentId: "net", position: { x: 40, y: 50 }, data: { kind: "vm", name: "vm", fields: {}, networkEdgeId: "vm-in-net" } }), block("db"), block("app")],
    edges: [line("e1", "app", "db"), line("e2", "db", "vm"), line("e3", "app", "vm")],
  };

  it("adds back the removed blocks and their lines, and nothing else", () => {
    // db was removed (with its lines e1 and e2); meanwhile someone else
    // removed the line e3, which this Undo must not bring back.
    const now = { nodes: [box("net"), before.nodes[1]!, block("app")], edges: [] };
    const back = restoreRemoved(now, before, ["db"]);
    expect(back.nodes.map((n) => n.id).sort()).toEqual(["app", "db", "net", "vm"]);
    expect(back.edges.map((e) => e.id).sort()).toEqual(["e1", "e2"]);
    expect(back.nodes.find((n) => n.id === "db")!.data.fields).toEqual({ size: "small" });
  });

  it("adds back a line removed on its own", () => {
    const now = { nodes: before.nodes, edges: [line("e1", "app", "db"), line("e2", "db", "vm")] };
    expect(restoreRemoved(now, before, [], ["e3"]).edges.map((e) => e.id)).toEqual(["e1", "e2", "e3"]);
  });

  it("skips a line whose other block is gone now", () => {
    // db was removed here; app was removed by someone else since.
    const now = { nodes: [box("net"), before.nodes[1]!], edges: [] };
    const back = restoreRemoved(now, before, ["db"]);
    expect(back.edges.map((e) => e.id)).toEqual(["e2"]);
  });

  it("puts a block whose box is gone back on the canvas where it was", () => {
    // The VM was removed here; the box was removed by someone else since.
    const now = { nodes: [block("db"), block("app")], edges: [] };
    const vm = restoreRemoved(now, before, ["vm"]).nodes.find((n) => n.id === "vm")!;
    expect(vm.parentId).toBeUndefined();
    expect(vm.position).toEqual({ x: 140, y: 150 });
    expect(vm.data.networkEdgeId).toBeUndefined();
  });

  it("does not add a block that is already back", () => {
    const back = restoreRemoved({ nodes: before.nodes, edges: before.edges }, before, ["db"]);
    expect(back.nodes).toHaveLength(4);
    expect(back.edges).toHaveLength(3);
  });
});

describe("saveOrder: saves are ordered by the database's time", () => {
  it("reads the time from A's PUT answer, or from the GET spelling, and never makes one up", () => {
    expect(savedAtOf({ latestUpdateAt: "2026-11-28T10:00:00.123456Z" })).toBe("2026-11-28T10:00:00.123456Z");
    expect(savedAtOf({ latest_update_at: "2026-11-28T10:00:00Z" })).toBe("2026-11-28T10:00:00Z");
    expect(savedAtOf({ id: "d1" })).toBeNull();
    expect(savedAtOf({ latestUpdateAt: "yesterday" })).toBeNull();
    expect(savedAtOf(null)).toBeNull();
  });

  it("compares times to the microsecond and across time zones", () => {
    expect(compareTimes("2026-11-28T10:00:00.000002Z", "2026-11-28T10:00:00.000001Z")).toBeGreaterThan(0);
    expect(compareTimes("2026-11-28T10:00:00.1Z", "2026-11-28T10:00:00.100000Z")).toBe(0);
    expect(compareTimes("2026-11-28T04:00:00-06:00", "2026-11-28T10:00:00Z")).toBe(0);
    expect(compareTimes("2026-11-28T09:59:59.999999Z", "2026-11-28T10:00:00Z")).toBeLessThan(0);
  });

  it("writes a save only when it is later than the one already marked", () => {
    const marked = { hash: "h1", by: "u1", at: "2026-11-28T10:00:00.5Z" };
    expect(laterSave(marked, "2026-11-28T10:00:00.6Z")).toBe(true);
    expect(laterSave(marked, "2026-11-28T10:00:00.4Z")).toBe(false);
    expect(laterSave(marked, "2026-11-28T10:00:00.5Z")).toBe(false);
  });

  it("replaces a mark with no time, as the service writes when it fills a room", () => {
    expect(laterSave(null, "2026-11-28T10:00:00Z")).toBe(true);
    expect(laterSave({ hash: "h0", by: null, at: null }, "2026-11-28T10:00:00Z")).toBe(true);
  });
});

describe("leaveWarning", () => {
  const peer = (id: string, canSave = true) => ({ id, canSave });
  const room = (peers: ReturnType<typeof peer>[], kind = "live") => ({ live: true, state: { kind }, peers });

  it("says the changes are lost only when nobody who can save them is here", () => {
    expect(leaveWarning("Shop", room([]), "me")).toBe("Changes to Shop are not saved. If you leave now, they are lost.");
    expect(leaveWarning("Shop", room([peer("b", false)]), "me")).toBe("Changes to Shop are not saved. If you leave now, they are lost.");
    expect(leaveWarning("Shop", room([peer("b")]), "me")).toBe("Changes to Shop are not saved. The other people here can still save them.");
    expect(leaveWarning("Shop", room([peer("me")]), "me")).toBe("Changes to Shop are not saved. Your other tab can still save them.");
  });

  it("says yours when editing alone, and does not promise anything while reconnecting", () => {
    expect(leaveWarning("Shop", { live: false, state: { kind: "off" }, peers: [] }, "me")).toBe("Your changes to Shop are not saved. If you leave now, they are lost.");
    expect(leaveWarning("Shop", room([], "reconnecting"), "me")).toContain("may be lost");
  });
});

describe("the codes shared with the sync service", () => {
  it("are the ones it uses", () => {
    const codes = readFileSync(new URL("../../../../../../backend/collaboration/src/codes.ts", import.meta.url), "utf8");
    expect(codes).toContain(`LEFT_WITHOUT_SAVING = ${LEFT_WITHOUT_SAVING};`);
    expect(codes).toContain(`roomReset: ${ROOM_RESET},`);
  });
});

describe("mayMark: two saves in one second", () => {
  const mark = (hash: string, at: string | null) => ({ hash, by: "b", at });
  const noon = "2026-11-30T12:00:00Z";

  it("marks a save sent after the other one was already marked", () => {
    expect(mayMark(mark("h1", noon), mark("h1", noon), noon)).toBe(true);
  });

  it("does not mark a save that crossed another in the same second", () => {
    expect(mayMark(mark("h1", noon), mark("h0", "2026-11-30T11:00:00Z"), noon)).toBe(false);
    expect(mayMark(mark("h1", noon), null, noon)).toBe(false);
  });

  it("still follows the time when the times differ", () => {
    expect(mayMark(mark("h1", noon), null, "2026-11-30T12:00:01Z")).toBe(true);
    expect(mayMark(mark("h1", noon), mark("h1", noon), "2026-11-30T11:59:59Z")).toBe(false);
  });
});

describe("a redraw that meets an unwritten rename", () => {
  const doc = (name: string, boxed: boolean): BlocksDocument => {
    const raw = {
      nodes: [
        { id: "a", type: "vm", position: { x: 0, y: 0 }, data: { name, fields: {} } },
        { id: "n", type: "network", position: { x: 300, y: 0 }, data: { name: "net", fields: {} } },
      ],
      edges: boxed ? [{ id: "a-n", source: "a", target: "n" }] : [],
    };
    const f = fromBlocksDocument(raw);
    return toBlocksDocument(f.nodes, f.edges);
  };
  const redraw = (canvas: BlocksDocument, room: BlocksDocument, prev: BlocksDocument) => {
    const local = fromBlocksDocument(canvas);
    const next = fromBlocksDocument(room);
    return toBlocksDocument(mergeNodes(local.nodes, next.nodes, prev), mergeEdges(local.edges, next.edges, prev));
  };

  it("keeps the server in the network someone else put it in", () => {
    const now = redraw(doc("renamed", false), doc("web", true), doc("web", false));
    expect(now.nodes.find((n) => n.id === "a")!.data.name).toBe("renamed");
    expect(now.edges).toHaveLength(1);
  });

  it("keeps the server in the network this person put it in, or took it out of", () => {
    expect(redraw(doc("web", true), doc("web", false), doc("web", false)).edges).toHaveLength(1);
    expect(redraw(doc("web", false), doc("web", true), doc("web", true)).edges).toHaveLength(0);
  });
});
