// Ordering saves by the database's time. Two people can press Save close
// together; meta.saved must end up describing the save the database kept
// last, whichever browser's message arrives last. So meta.saved.at is the
// diagram's update time from A's own answer to the save, never this
// browser's clock, and a browser only writes meta.saved when its save is
// later than the one already there.

import type { SavedMark } from "./sharedDoc";

// savedAtOf reads the database's update time from A's answer to a save, or
// null when it has none. A's PUT /diagram answers with latestUpdateAt; A's
// GET /diagram (which the save falls back to when the PUT answers without
// the diagram) names the same column latest_update_at. Never made up.
export function savedAtOf(diagram: unknown): string | null {
  if (!diagram || typeof diagram !== "object") return null;
  const d = diagram as { latestUpdateAt?: unknown; latest_update_at?: unknown };
  const at = typeof d.latestUpdateAt === "string" ? d.latestUpdateAt : typeof d.latest_update_at === "string" ? d.latest_update_at : null;
  return at && parseTime(at) ? at : null;
}

// A time as A writes it (RFC 3339, with up to nanoseconds), as whole
// milliseconds since 1970 plus the digits beyond them, so two saves in the
// same millisecond still compare correctly. null when it cannot be read.
function parseTime(t: string): { ms: number; rest: number } | null {
  const m = /^(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2})(?:\.(\d{1,9}))?(Z|[+-]\d{2}:\d{2})$/.exec(t);
  if (!m) return null;
  const digits = (m[2] ?? "").padEnd(9, "0");
  const ms = Date.parse(`${m[1]}.${digits.slice(0, 3)}${m[3]}`);
  return Number.isNaN(ms) ? null : { ms, rest: Number(digits.slice(3)) };
}

// compareTimes is negative, zero or positive as a is earlier than, the same
// as, or later than b.
export function compareTimes(a: string, b: string): number {
  const x = parseTime(a);
  const y = parseTime(b);
  if (!x || !y) return Number.NaN;
  return x.ms !== y.ms ? x.ms - y.ms : x.rest - y.rest;
}

// laterSave says whether a save at `at` may replace the mark already in the
// room: when there is none, when it has no time (the service writes none when
// it fills a room) or one that cannot be read, or when `at` is later.
export function laterSave(current: SavedMark | null, at: string): boolean {
  if (!current?.at) return true;
  const c = compareTimes(at, current.at);
  return Number.isNaN(c) || c > 0;
}

// mayMark says whether this browser's save at `at` may become the room's mark.
// A's times are whole seconds, so two saves can share one. A mark is written
// only once its save is done, so a save sent while `current` was already the
// mark (markAtSend) is later than it, even at the same time. Two saves that
// crossed in one second stay unmarked: "Saved" is never shown for a guess.
export function mayMark(current: SavedMark | null, markAtSend: SavedMark | null, at: string): boolean {
  if (laterSave(current, at)) return true;
  if (!current?.at || compareTimes(at, current.at) !== 0) return false;
  return markAtSend?.hash === current.hash && markAtSend.at === current.at && markAtSend.by === current.by;
}
