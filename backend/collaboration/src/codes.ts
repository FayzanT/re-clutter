// Close codes we send when we shut a WebSocket.
// The browser cannot read the HTTP status of a failed WebSocket.
// So we open the socket first, then close it with one of these codes.
// The editor stops retrying on 4400, 4401, 4403 and 4404, and starts again on 4409.
export const CLOSE = {
  badRequest: 4400,
  unauthorized: 4401,
  forbiddenOrigin: 4403,
  // Used for both "does not exist" and "no access", same as A.
  // This way nobody can tell if another org's diagram exists.
  notFound: 4404,
  // The client holds a copy of a room that is gone. Merging it into the room
  // made since would lose or bring back edits, so it must start again.
  roomReset: 4409,
  // Someone who was in the room is bringing it back. Try again in a moment.
  notReady: 4425,
  full: 4429,
  upstream: 4500,
} as const;

// The code the editor closes with when its user leaves without saving. If that
// empties the room, the room is dropped at once, so the changes they chose to
// lose do not come back when the diagram is opened again.
export const LEFT_WITHOUT_SAVING = 4000;

export type CloseCode = (typeof CLOSE)[keyof typeof CLOSE];
