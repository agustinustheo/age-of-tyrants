// What Cloudflare gives the Worker: its objects and its settings. wrangler.jsonc names them.
import { readOrigins, readPublicUrl, whole, yes } from '@tyrants/rooms';
import type { Lobby } from './lobby.ts';
import type { BattleRoom } from './room.ts';

export interface Env {
  ROOMS: DurableObjectNamespace<BattleRoom>;
  LOBBY: DurableObjectNamespace<Lobby>;
  CONNECTS: RateLimit;
  PUBLIC_URL?: string;
  ALLOWED_ORIGINS?: string;
  LIST_ROOMS?: string;
  MAX_ROOMS?: string;
  /** Signs passes to rooms. Set as a secret. */
  ROOM_SECRET?: string;
}

interface Settings {
  /** Addresses at which friends can open the game. */
  urls: string[];
  /** Other websites whose pages may use this server. */
  origins: string[];
  listRooms: boolean;
  maxRooms: number;
  secret: string;
}

export function readSettings(env: Env): Settings {
  const { PUBLIC_URL, ALLOWED_ORIGINS, LIST_ROOMS, MAX_ROOMS } = env;
  const all = { PUBLIC_URL, ALLOWED_ORIGINS, LIST_ROOMS, MAX_ROOMS };
  const url = readPublicUrl(all);
  return {
    urls: url ? [url] : [],
    origins: readOrigins(all),
    listRooms: yes(all, 'LIST_ROOMS', false),
    maxRooms: whole(all, 'MAX_ROOMS', 300, 1, 100_000),
    secret: env.ROOM_SECRET?.trim() ?? '',
  };
}

/** The one object that knows of all rooms. */
export const lobbyOf = (env: Env): DurableObjectStub<Lobby> => env.LOBBY.getByName('lobby');

/** The Worker tells an object with these who is asking, and that the object is to become a new room. */
export const ASKER = 'x-asker';
export const OPENING = 'x-opening';
