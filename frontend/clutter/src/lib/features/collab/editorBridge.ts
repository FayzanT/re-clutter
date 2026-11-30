// Small rules the blocks editor follows while live, kept here so the
// editor's own file changes little and each rule has a test.

import { absolutePosition, parentsFirst, type BlockEdge, type BlockNode } from "../diagram/blocksDocument";

// editorDirty is whether the editor shows "Unsaved changes". Live, it is the
// room's answer (its hash against its last save's), but only once that is
// known: until the first hash is worked out it is null, and the editor's own
// check (the canvas against the last save it knows) decides, so "Saved" is
// never shown just because the answer has not come yet.
export function editorDirty(live: { live: boolean; dirty: boolean | null }, localDirty: boolean): boolean {
  return live.live && live.dirty !== null ? live.dirty : localDirty;
}

// leaveWarning is what the dialog says on leaving with unsaved changes. Live,
// the changes stay with whoever is still in the room and can save (this person
// in another tab counts), so only the last one to leave loses them.
export function leaveWarning(
  name: string,
  live: { live: boolean; state: { kind: string }; peers: { id: string; canSave: boolean }[] },
  ownId: string | null,
): string {
  if (!live.live) return `Your changes to ${name} are not saved. If you leave now, they are lost.`;
  if (live.state.kind === "reconnecting") return `Changes to ${name} are not saved, and live editing is reconnecting. If you leave now, yours may be lost.`;
  const savers = live.peers.filter((p) => p.canSave);
  if (savers.length === 0) return `Changes to ${name} are not saved. If you leave now, they are lost.`;
  const who = savers.some((p) => p.id !== ownId) ? "The other people here" : "Your other tab";
  return `Changes to ${name} are not saved. ${who} can still save them.`;
}

type Canvas = { nodes: BlockNode[]; edges: BlockEdge[] };

// restoreRemoved brings back what one removal took, for the Undo in its
// toast while live. The snapshot undo cannot be used live: it would also
// wipe out everything other people did since. Instead this adds back, to the
// canvas as it is now, the removed blocks that are still missing and the
// lines that went with them (the lines removed on their own, by id, and the
// lines touching a removed block). A line whose other block is gone now is
// skipped. A block that was in a box which is gone now goes back on the
// canvas where it was. The result is an ordinary local edit, which the live
// mirror sends to the room.
export function restoreRemoved(now: Canvas, before: Canvas, goneBlocks: string[], goneLines: string[] = []): Canvas {
  const blocks = new Set(goneBlocks);
  const lines = new Set(goneLines);
  const have = new Set(now.nodes.map((n) => n.id));
  const beforeById = new Map(before.nodes.map((n) => [n.id, n]));

  const back = before.nodes.filter((n) => blocks.has(n.id) && !have.has(n.id));
  const ids = new Set([...have, ...back.map((n) => n.id)]);
  const added = back.map((n): BlockNode => {
    const out: BlockNode = { ...n, selected: false, data: { ...n.data, fields: { ...n.data.fields } } };
    if (n.parentId && !ids.has(n.parentId)) {
      out.position = absolutePosition(n, beforeById);
      delete out.parentId;
      delete out.extent;
      out.data.networkEdgeId = undefined;
    }
    return out;
  });

  const haveLines = new Set(now.edges.map((e) => e.id));
  const addedLines = before.edges
    .filter((e) => !haveLines.has(e.id) && (lines.has(e.id) || blocks.has(e.source) || blocks.has(e.target)))
    .filter((e) => ids.has(e.source) && ids.has(e.target))
    .map((e): BlockEdge => ({ ...e, selected: false }));

  return { nodes: parentsFirst([...now.nodes, ...added]), edges: [...now.edges, ...addedLines] };
}
