// Finds the way in: the game's server, or the room of claude.ai where there is one.
import { findClaudeRoom } from './room.ts';
import { findServer } from './socket.ts';
import type { Hub } from './types.ts';

let found: Promise<Hub | null> | null = null;

/**
 * Null when nobody can be reached from here. Asking again tries again.
 * `server` is the address of the game's server when it is not the one this page came from. It goes first, because
 * everybody can reach it, and claude.ai lets in only some.
 */
export function findHub(server: string | null = null): Promise<Hub | null> {
  found ||= (async () => {
    const hub =
      (server && (await findServer(server))) ||
      (window.claude?.use && (await findClaudeRoom())) ||
      (server ? null : await findOwnServer());
    if (!hub) {
      found = null;
    }
    return hub;
  })();
  return found;
}

const findOwnServer = async (): Promise<Hub | null> =>
  /^https?:$/.test(location.protocol) ? findServer(location.origin) : null;
