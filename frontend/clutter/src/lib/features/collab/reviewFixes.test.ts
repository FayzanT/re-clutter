import { describe, expect, it } from "vitest";
import type { BlockEdge, BlockNode } from "../diagram/blocksDocument";
import { editorDirty, restoreRemoved } from "./editorBridge";
import { compareTimes, laterSave, savedAtOf } from "./saveOrder";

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
