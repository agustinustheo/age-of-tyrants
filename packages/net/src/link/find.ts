// Finds the way in: the room of claude.ai where there is one, else the game's own server.
import { findClaudeRoom } from './room.ts';
import { findServer } from './socket.ts';
import type { Hub } from './types.ts';

let found: Promise<Hub | null> | null = null;

/** Null when nobody can be reached from here. Asking again tries again. */
export function findHub(): Promise<Hub | null> {
  found ||= (async () => {
    const hub = (window.claude?.use ? await findClaudeRoom() : null) ?? (await findServer());
    if (!hub) {
      found = null;
    }
    return hub;
  })();
  return found;
}
