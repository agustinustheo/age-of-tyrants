// What a page and the relay say to each other over the socket. The relay passes `d` on without looking into it.
// This file needs neither the page nor the game, so both ends import it.
import { asNumber, asText, isRecord, parseJson } from './check.ts';
import { isCode } from './code.ts';

export { isCode, newCode } from './code.ts';

/** May someone new still get a seat? */
export type RoomNow = 'open' | 'full' | 'begun';

/** What the host tells the relay about the room. */
export interface Ad {
  host: string;
  map: string;
  /** Seats taken. */
  n: number;
  now: RoomNow;
  /** A battle runs: it has begun, and is neither paused nor over. */
  run?: true;
}
export interface OpenRoom extends Ad {
  code: string;
}

/** Why the relay does not let someone in. */
export type Refusal =
  /** There is no room with this code here. */
  | 'missing'
  /** There was one, and everybody has left it. */
  | 'over'
  /** There is one, but nobody is in it at the moment. */
  | 'away'
  | 'full'
  | 'begun'
  /** As many people watch as there is space for. */
  | 'crowded'
  /** The server has as many rooms as it can hold. */
  | 'busy'
  /** Too many tries from this address. */
  | 'many'
  /** The page comes from a website that may not use this server. */
  | 'site'
  /** The server is about to restart. */
  | 'stopping'
  /** The server has used up what it may do in a day. */
  | 'today'
  /** Nothing has happened in the room for hours. */
  | 'idle';
const REFUSALS: readonly string[] = [
  'missing',
  'over',
  'away',
  'full',
  'begun',
  'crowded',
  'busy',
  'many',
  'site',
  'stopping',
  'today',
  'idle',
] satisfies Refusal[];

/** The first thing a page says: why it has come. */
export type Arrival =
  /** To hear which rooms are open. */
  | { list: 1 }
  /** To open a room. The relay chooses the code. */
  | { open: 1 }
  /** To hear how a room is, without going in. */
  | { ask: string }
  | {
      join: string;
      /** They say they have a seat there. The players check that themselves. */
      back?: boolean;
      /** They only want to watch. That has places of its own, also when all seats are taken or the battle runs. */
      watch?: boolean;
      /** The secret of their last connection, which this one replaces. */
      was?: string;
      /** Shows that they were in the room. With it a room comes back after a restart of the server. */
      pass?: string;
    };

/**
 * And later, in a room: something for everyone in it or only for those in `to`, or how it is. What someone who watches
 * says goes to the host alone, whatever is in `to`.
 */
export type ToRelay = Arrival | { d: unknown; to?: string[] } | { ad: Ad | null };

/** From the relay. A message may hold several of these. */
export interface FromRelay {
  /** Your connection's id, which others see, and its secret, which they do not. */
  i?: string;
  k?: string;
  /** The room's code, and the pass to it. */
  c?: string;
  s?: string;
  /** Addresses at which friends can open the game. */
  u?: string[];
  /** Connections in the room, oldest first. */
  p?: string[];
  /** Those among them who only watch. */
  w?: string[];
  /** A message: who sent it, and what. */
  f?: string;
  d?: unknown;
  /** Open rooms, for those who asked for the list. null when this server keeps them to itself. */
  rooms?: OpenRoom[] | null;
  /** How a room is that was asked about. */
  is?: 'open' | Refusal;
  /** Not let in, or sent away. */
  no?: Refusal;
  /** Nothing but a sign of life. */
  b?: 1;
}

export const RELAY_PATH = '/play';

/**
 * Where a page opens its socket. The server of Cloudflare keeps each room in a place of its own, so it has to know the
 * room before it takes the connection. The page still says why it has come in its first message, because addresses are
 * often written down and secrets must not be. apps/server does not need what is after the question mark.
 */
export const addressFor = (a: Arrival): string =>
  `${RELAY_PATH}?${'join' in a ? `room=${a.join}` : 'ask' in a ? `room=${a.ask}` : 'open' in a ? 'open' : 'list'}`;

/** What is after the question mark in such an address, or null when it makes no sense. */
export function readAddress(search: string): 'list' | 'open' | { room: string } | null {
  const q = search.replace(/^\?/, '');
  if (q === 'list' || q === 'open') {
    return q;
  }
  const room = /^room=(.*)$/.exec(q)?.[1] ?? '';
  return isCode(room) ? { room } : null;
}

/** Milliseconds between two signs of life from the relay. */
export const BEAT = 4000;
/** A page closes its socket with this code when the player leaves for good. */
export const LEFT = 4000;
/**
 * A page sends exactly this when it has been quiet or has heard nothing for a while. A server that does not speak by
 * itself answers with the same, so that both know the other is still there.
 */
export const SIGN = '{"b":1}';

const text = (v: unknown, n: number): string => (v ? asText(v).slice(0, n) : '');
const strings = (v: unknown): string[] | undefined =>
  Array.isArray(v) ? v.filter((x) => typeof x === 'string') : undefined;
const string = (v: unknown): string | undefined =>
  typeof v === 'string' && v ? v.slice(0, 200) : undefined;
const refusal = (v: unknown): Refusal | undefined =>
  REFUSALS.includes(v as string) ? (v as Refusal) : undefined;

export function readAd(v: unknown): Ad | null {
  return isRecord(v)
    ? {
        host: text(v.host, 24),
        map: text(v.map, 16),
        n: asNumber(v.n) | 0,
        now: v.now === 'full' || v.now === 'begun' ? v.now : 'open',
        ...(v.run === true && { run: true }),
      }
    : null;
}

/** What a page sent, or null when it makes no sense. */
export function readToRelay(raw: string): ToRelay | null {
  const m = parseJson(raw);
  if (!isRecord(m)) {
    return null;
  }
  if ('d' in m) {
    const to = strings(m.to)?.slice(0, 40);
    return { d: m.d, ...(to && { to }) };
  }
  if ('ad' in m) {
    return { ad: readAd(m.ad) };
  }
  if (m.list) {
    return { list: 1 };
  }
  if (m.open) {
    return { open: 1 };
  }
  if ('ask' in m) {
    return isCode(asText(m.ask)) ? { ask: asText(m.ask) } : null;
  }
  return isCode(asText(m.join))
    ? {
        join: asText(m.join),
        back: !!m.back,
        watch: !!m.watch,
        was: string(m.was),
        pass: string(m.pass),
      }
    : null;
}

/** What the relay sent, or null when it makes no sense. */
export function readFromRelay(raw: unknown): FromRelay | null {
  const m = typeof raw === 'string' ? parseJson(raw) : undefined;
  if (!isRecord(m)) {
    return null;
  }
  return {
    i: string(m.i),
    k: string(m.k),
    c: string(m.c),
    s: string(m.s),
    u: strings(m.u),
    p: strings(m.p),
    w: strings(m.w),
    f: string(m.f),
    d: m.d,
    rooms: Array.isArray(m.rooms) ? m.rooms.flatMap(readRoom) : m.rooms === null ? null : undefined,
    is: m.is === 'open' ? 'open' : refusal(m.is),
    no: refusal(m.no),
  };
}

function readRoom(v: unknown): OpenRoom[] {
  const ad = readAd(v);
  return ad && isRecord(v) && isCode(asText(v.code)) ? [{ code: asText(v.code), ...ad }] : [];
}
