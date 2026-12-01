// Converts a saved blocks diagram to the shared Yjs document, and back.
// The saved format belongs to B (frontend blocksDocument.ts). We do not change it.
// The frontend has its own copy of this conversion.
// Both copies are tested with test/fixtures/blocks-doc.json so they stay the same.

import { createHash } from "node:crypto";
import * as Y from "yjs";

export interface BlocksNode {
  id: string;
  type: string;
  position: { x: number; y: number };
  // The size of a network's box. B saves it for networks only.
  width?: number;
  height?: number;
  data: { name: string; fields: Record<string, unknown> };
}

export interface BlocksEdge {
  id: string;
  source: string;
  target: string;
}

export interface BlocksDocument {
  engine: "blocks";
  nodes: BlocksNode[];
  edges: BlocksEdge[];
}

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

// Compare two ids as plain strings. Do not use localeCompare here.
// It can give a different order on another machine.
const byId = (a: { id: string }, b: { id: string }): number => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

const positive = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v) && v > 0;

// A box size is kept only when both width and height are good numbers.
// The frontend reads it the same way.
function sizeOf(width: unknown, height: unknown): { width: number; height: number } | null {
  return positive(width) && positive(height) ? { width, height } : null;
}

// Make a node, with the size only when there is one.
function makeNode(
  id: string,
  type: string,
  position: { x: number; y: number },
  size: { width: number; height: number } | null,
  data: { name: string; fields: Record<string, unknown> },
): BlocksNode {
  return size ? { id, type, position, width: size.width, height: size.height, data } : { id, type, position, data };
}

// Read a saved document. It can hold anything, so we check every value.
// Bad nodes and edges are skipped. This follows fromBlocksDocument in the frontend.
export function parseSaved(data: unknown): BlocksDocument {
  const doc: BlocksDocument = { engine: "blocks", nodes: [], edges: [] };
  if (!isRecord(data)) return doc;
  const rawNodes = Array.isArray(data.nodes) ? data.nodes : [];
  const rawEdges = Array.isArray(data.edges) ? data.edges : [];

  for (const n of rawNodes) {
    if (!isRecord(n) || typeof n.id !== "string" || typeof n.type !== "string") continue;
    const pos = isRecord(n.position) ? n.position : {};
    const d = isRecord(n.data) ? n.data : {};
    doc.nodes.push(
      makeNode(
        n.id,
        n.type,
        { x: typeof pos.x === "number" ? pos.x : 0, y: typeof pos.y === "number" ? pos.y : 0 },
        sizeOf(n.width, n.height),
        {
          name: typeof d.name === "string" ? d.name : "",
          fields: isRecord(d.fields) ? { ...d.fields } : {},
        },
      ),
    );
  }

  const ids = new Set(doc.nodes.map((n) => n.id));
  for (const e of rawEdges) {
    if (!isRecord(e) || typeof e.source !== "string" || typeof e.target !== "string") continue;
    if (!ids.has(e.source) || !ids.has(e.target)) continue;
    const id = typeof e.id === "string" && e.id ? e.id : `${e.source}-${e.target}`;
    doc.edges.push({ id, source: e.source, target: e.target });
  }
  return doc;
}

// Put a document in a fixed order, so the same diagram always looks the same.
// Nodes and edges are sorted by id. Bad edges are removed:
// an edge to a missing node, an edge from a node to itself, and a repeated edge.
// This follows toBlocksDocument in the frontend.
export function canonical(doc: BlocksDocument): BlocksDocument {
  const nodes = [...doc.nodes].sort(byId);
  const ids = new Set(nodes.map((n) => n.id));
  const seen = new Set<string>();
  const edges: BlocksEdge[] = [];
  for (const e of [...doc.edges].sort(byId)) {
    const key = `${e.source}\u0000${e.target}`;
    if (!ids.has(e.source) || !ids.has(e.target) || e.source === e.target || seen.has(key)) continue;
    seen.add(key);
    edges.push(e);
  }
  return { engine: "blocks", nodes, edges };
}

// Turn a value into JSON text with object keys in sorted order.
function stableJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(",")}]`;
  if (isRecord(value)) {
    const keys = Object.keys(value).sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${stableJson(value[k])}`).join(",")}}`;
  }
  return JSON.stringify(value) ?? "null";
}

// The hash of a diagram's name and content. The editor uses it to show "Saved".
// Two diagrams with the same content always get the same hash.
export function savedHash(name: string, doc: BlocksDocument): string {
  const { nodes, edges } = canonical(doc);
  return createHash("sha256").update(stableJson({ name, nodes, edges })).digest("hex");
}

// Fill an empty shared document from the saved copy. Only the server does this.
// Layout:
//   nodes: map of node id -> map { kind, name, position, size (only for a box), fields (a map) }
//          size is { width, height } in one entry, so the two always change together.
//   edges: map of edge id -> { source, target }
//   meta:  map { name, saved: { hash, by, at } }
export function fillDoc(ydoc: Y.Doc, saved: unknown, name: string): void {
  const doc = parseSaved(saved);
  ydoc.transact(() => {
    const nodes = ydoc.getMap("nodes");
    for (const n of doc.nodes) {
      // Each field is its own entry. Two users can then edit two fields at once.
      const fields = new Y.Map<unknown>();
      for (const [key, value] of Object.entries(n.data.fields)) fields.set(key, value);
      const node = new Y.Map<unknown>();
      node.set("kind", n.type);
      node.set("name", n.data.name);
      node.set("position", { x: n.position.x, y: n.position.y });
      if (n.width !== undefined && n.height !== undefined) node.set("size", { width: n.width, height: n.height });
      node.set("fields", fields);
      nodes.set(n.id, node);
    }

    const edges = ydoc.getMap("edges");
    for (const e of doc.edges) edges.set(e.id, { source: e.source, target: e.target });

    // The room starts equal to the saved copy, so it counts as saved.
    const meta = ydoc.getMap("meta");
    meta.set("name", name);
    meta.set("saved", { hash: savedHash(name, doc), by: null, at: null });
  });
}

// Read the shared document back into the saved format.
// Clients can write anything, so we check every value again.
export function readDoc(ydoc: Y.Doc): { name: string; document: BlocksDocument } {
  const nodes: BlocksNode[] = [];
  ydoc.getMap("nodes").forEach((node, id) => {
    if (!(node instanceof Y.Map)) return;
    const kind = node.get("kind");
    if (typeof kind !== "string") return;
    const name = node.get("name");
    const pos = node.get("position");
    const fields = node.get("fields");
    const size = node.get("size");
    nodes.push(
      makeNode(
        id,
        kind,
        {
          x: isRecord(pos) && typeof pos.x === "number" ? pos.x : 0,
          y: isRecord(pos) && typeof pos.y === "number" ? pos.y : 0,
        },
        isRecord(size) ? sizeOf(size.width, size.height) : null,
        {
          name: typeof name === "string" ? name : "",
          fields: fields instanceof Y.Map ? (fields.toJSON() as Record<string, unknown>) : {},
        },
      ),
    );
  });

  const edges: BlocksEdge[] = [];
  ydoc.getMap("edges").forEach((edge, id) => {
    if (!isRecord(edge) || typeof edge.source !== "string" || typeof edge.target !== "string") return;
    edges.push({ id, source: edge.source, target: edge.target });
  });

  const name = ydoc.getMap("meta").get("name");
  return { name: typeof name === "string" ? name : "", document: canonical({ engine: "blocks", nodes, edges }) };
}

function savedMark(ydoc: Y.Doc): Record<string, unknown> | null {
  const saved = ydoc.getMap("meta").get("saved");
  return isRecord(saved) ? saved : null;
}

// Does the document hold exactly what was last saved?
export function matchesMark(ydoc: Y.Doc): boolean {
  const { name, document } = readDoc(ydoc);
  return savedMark(ydoc)?.hash === savedHash(name, document);
}

// When the last save was marked, in ms since 1970. Null if the mark has no time.
export function markedAt(ydoc: Y.Doc): number | null {
  const at = savedMark(ydoc)?.at;
  const ms = typeof at === "string" ? Date.parse(at) : Number.NaN;
  return Number.isNaN(ms) ? null : ms;
}

// Does the document hold this saved diagram? Box sizes are left out: A's save drops them.
export function holds(ydoc: Y.Doc, saved: unknown, name: string): boolean {
  const here = readDoc(ydoc);
  const plain = (doc: BlocksDocument): string => {
    const { nodes, edges } = canonical(doc);
    return stableJson({ nodes: nodes.map(({ width: _w, height: _h, ...rest }) => rest), edges });
  };
  return here.name === name && plain(here.document) === plain(parseSaved(saved));
}

// A room's own id, and the newest save it was filled with, kept in the document
// so that a copy of it can be recognised after the service lost the room.
export interface RoomId {
  id: number;
  savedAt: number | null;
}

export function writeRoomId(ydoc: Y.Doc, room: RoomId): void {
  ydoc.getMap("meta").set("room", { id: room.id, savedAt: room.savedAt });
}

export function readRoomId(ydoc: Y.Doc): RoomId | null {
  const room = ydoc.getMap("meta").get("room");
  if (!isRecord(room) || typeof room.id !== "number") return null;
  return { id: room.id, savedAt: typeof room.savedAt === "number" ? room.savedAt : null };
}

// Note that the diagram was saved elsewhere. No content has an empty hash, so
// the room shows unsaved changes until someone in it saves.
export function markSavedElsewhere(ydoc: Y.Doc, at: number): void {
  ydoc.getMap("meta").set("saved", { hash: "", by: null, at: new Date(at).toISOString() });
}
