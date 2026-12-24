// What a page and the relay say to each other over the socket. The relay passes `d` on without looking into it.
// This file needs neither the page nor the game, so both ends import it.
import { isRecord, parseJson } from './check.ts';

/** How a room shows up in the list of open battles. */
export interface Ad {
  host: string;
  map: string;
  /** Seats taken. */
  n: number;
}
export interface OpenRoom extends Ad {
  code: string;
}

/** From a page: something for everyone in the room, or its listing (null takes it off the list). */
export type ToRelay = { d: unknown } | { ad: Ad | null };

/** From the relay. A message may hold several of these. */
export interface FromRelay {
  /** Your connection's id, and the addresses friends on this network can open. */
  i?: string;
  u?: string[];
  /** Connections in the room, oldest first. */
  p?: string[];
  /** A message: who sent it, and what. */
  f?: string;
  d?: unknown;
  /** Open rooms, for those who asked for the list. */
  rooms?: OpenRoom[];
}

export const RELAY_PATH = '/play';
/** A room code, as a pattern the relay enforces. */
export const isCode = (s: string): boolean => /^[a-z0-9]{4,12}$/.test(s);

const text = (v: unknown, n: number): string => String(v || '').slice(0, n);

export function readAd(v: unknown): Ad | null {
  return isRecord(v) ? { host: text(v.host, 24), map: text(v.map, 16), n: Number(v.n) | 0 } : null;
}

/** What a page sent, or null when it makes no sense. */
export function readToRelay(raw: string): ToRelay | null {
  const m = parseJson(raw);
  if (!isRecord(m)) {
    return null;
  }
  if ('ad' in m) {
    return { ad: readAd(m.ad) };
  }
  return 'd' in m ? { d: m.d } : null;
}

const strings = (v: unknown): string[] | undefined =>
  Array.isArray(v) ? v.filter((x) => typeof x === 'string') : undefined;
const string = (v: unknown): string | undefined => (typeof v === 'string' && v ? v : undefined);

/** What the relay sent, or null when it makes no sense. */
export function readFromRelay(raw: unknown): FromRelay | null {
  const m = typeof raw === 'string' ? parseJson(raw) : undefined;
  if (!isRecord(m)) {
    return null;
  }
  return {
    i: string(m.i),
    u: strings(m.u),
    p: strings(m.p),
    f: string(m.f),
    d: m.d,
    rooms: Array.isArray(m.rooms) ? m.rooms.flatMap(readRoom) : undefined,
  };
}

function readRoom(v: unknown): OpenRoom[] {
  const ad = readAd(v);
  return ad && isRecord(v) ? [{ code: String(v.code), ...ad }] : [];
}
