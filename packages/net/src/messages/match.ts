// What the players of a match say to each other. Everything here came over the network: `readMessage` checks its shape,
// and the match checks whether the sender may say it. Orders inside are checked by the simulation itself.
import type {
  BattleConfig,
  Command,
  DifficultyId,
  FactionId,
  MapId,
  MapSizeId,
  StartId,
} from '@tyrants/sim';
import { DIFFICULTY, FACTIONS, MAP_SIZES, MAPS } from '@tyrants/sim';
import { clean, isRecord, pick, whole } from './check.ts';
import type { Field } from './field.ts';
import { OLD_LAND, readField, strange } from './field.ts';

/** Most players. */
export const SEATS = 6;
/** Ticks in a turn. */
export const TURN = 4;
/** Most characters of orders, or of a state, in one message. */
export const CHUNK = 2600;
export const SPEEDS = [1, 1.5, 2, 3] as const;
export type Speed = (typeof SPEEDS)[number];
export const isSpeed = (v: unknown): v is Speed => (SPEEDS as readonly unknown[]).includes(v);
export const STARTS: readonly StartId[] = ['standard', 'high', 'tyrant'];
export const isStart = (v: unknown): v is StartId => (STARTS as readonly unknown[]).includes(v);

/** A place in the room, for a person or a computer. Seat 1 is player 1 and so on. */
export interface Seat {
  k: 'h' | 'c';
  /** Connection id. */
  p?: string;
  /** Tag made from the player's secret. It tells whose seat it is, and their lock proves it: see match/proof.ts. */
  g?: string;
  x?: string;
  /** Name. */
  n?: string;
  /** Faction and side. */
  f: FactionId;
  m: number;
  /** Difficulty of a computer. */
  d?: DifficultyId;
  /** Ready. */
  r: boolean;
  /** The newest rules for land that their page knows: see field.ts. */
  v?: number;
  /** A computer minds the town while they are gone. */
  ai?: boolean;
  told?: 1;
}

/** Someone who only watches. */
export interface Viewer {
  /** Connection id and name. */
  p: string;
  n: string;
}

export interface RoomSettings {
  map: MapId;
  size: MapSizeId;
  seed: number;
  start: StartId;
  speed: Speed;
}

/** The room as the host sees it. The host repeats it every two seconds. */
export interface Lobby extends RoomSettings {
  t: 'lob';
  /** Counts changes of host. */
  e: number;
  /** The host's connection. */
  h: string;
  seats: Seat[];
  /** Tags of players the host sent away. */
  out: string[];
  /** Set once the battle has begun. */
  cfg: BattleConfig | null;
  /** The last turn. */
  n: number;
  /** The last order number the host has from each seat. */
  q: number[];
  /** Who watches. A host from before anyone could does not say. */
  w: Viewer[];
  /** The host's last checksum, for those who watch. */
  s?: readonly [turn: number, sum: number];
}

/** What the players tell each other beside orders to units. */
export type MatchCommand =
  | Command
  | [op: 'pause']
  | [op: 'resume']
  | [op: 'speed', speed: Speed]
  | [op: 'say', text: string];

/** An order on its way to the host. The numbers of one player only ever go up. */
export type SentOrder = [q: number, op: string, ...args: unknown[]];
/** An order in a turn. Player 0 is the match itself. */
export type TurnOrder = [player: number, q: number, op: string, ...args: unknown[]];

/** The orders everyone plays on the same tick. */
export interface Turn {
  t: 'T';
  n: number;
  /** Ticks it lasts: 0 while the battle is paused. */
  k: number;
  s: Speed;
  c: TurnOrder[];
}

/** "Here I am", from someone who wants a seat or is back. */
export interface Hello {
  t: 'hi';
  n: string;
  /** Their tag, and what opens the lock of their seat. */
  g: string;
  x: string;
  f: FactionId;
  m: number;
  r: boolean;
  v: number;
}

export type Message =
  | Lobby
  | Hello
  | Turn
  | { t: 'bye' }
  /** Turns a to b are missing. */
  | { t: 'N'; a: number; b: number }
  /** Turns someone asked for. */
  | { t: 'L'; c: unknown[] }
  /** Orders for the host. */
  | { t: 'C'; c: SentOrder[] }
  /** How far someone is, and their last checksum. */
  | { t: 'A'; at: number; top: number; h?: [turn: number, sum: number] }
  /** Pieces of the state that are missing, or null for all of it. */
  | { t: 'SN'; n: number; miss: number[] | null }
  /** Piece i of z of the state after turn n, for the seats in `to`. */
  | { t: 'S'; n: number; to: number[]; i: number; z: number; d: string }
  /** From someone who watches. They need the turns from `at`, the whole battle when it is -1, or nothing for now. */
  | { t: 'W'; n: string; at: number | null }
  /** Piece i of z of an exact copy of the battle in which turn n is the next. */
  | { t: 'V'; n: number; i: number; z: number; d: string };

const LONG = 1e9;

export function readTurn(v: unknown): Turn | null {
  if (!isRecord(v) || !Number.isInteger(v.n) || !Array.isArray(v.c)) {
    return null;
  }
  return {
    t: 'T',
    n: v.n as number,
    k: v.k === 0 ? 0 : TURN,
    s: isSpeed(v.s) ? v.s : 1.5,
    c: v.c.filter(
      (c): c is TurnOrder => Array.isArray(c) && Number.isInteger(c[0]) && typeof c[2] === 'string',
    ),
  };
}

const isOrder = (c: unknown): c is SentOrder =>
  Array.isArray(c) && Number.isSafeInteger(c[0]) && typeof c[1] === 'string';

function readSeat(s: unknown): Seat {
  if (!isRecord(s)) {
    throw new TypeError('A seat is missing');
  }
  return {
    k: s.k === 'c' ? 'c' : 'h',
    p: String(s.p || ''),
    g: String(s.g || ''),
    x: String(s.x || '').slice(0, 64),
    n: clean(s.n),
    f: pick(FACTIONS, s.f, 'iron'),
    m: whole(s.m, 1, SEATS, 1),
    d: pick(DIFFICULTY, s.d, 'easy'),
    r: !!s.r,
    v: whole(s.v, 1, 999, OLD_LAND),
    ai: !!s.ai,
  };
}

/** Of the battle in it only the land is read: every player sets the rest up again from the room. */
function readLobby(
  m: Record<string, unknown>,
):
  | (Omit<Lobby, 'cfg' | 'w'> & {
      w: Viewer[] | null;
      begun: boolean;
      field: Field;
      strange: boolean;
    })
  | null {
  if (!Array.isArray(m.seats) || m.seats.length > SEATS || !Number.isInteger(m.e)) {
    return null;
  }
  return {
    t: 'lob',
    e: m.e as number,
    h: String(m.h),
    map: pick(MAPS, m.map, 'plains'),
    // a host from before there was a choice does not say, and plays on what is now called small
    size: pick(MAP_SIZES, m.size, 'small'),
    seed: whole(m.seed, 1, 99999, 7),
    start: isStart(m.start) ? m.start : 'standard',
    speed: isSpeed(m.speed) ? m.speed : 1.5,
    seats: m.seats.map(readSeat),
    out: Array.isArray(m.out) ? m.out.map(String).slice(0, 40) : [],
    begun: !!m.cfg,
    field: readField(m.cfg),
    strange: strange(m),
    n: whole(m.n, 0, LONG, 0),
    q: Array.isArray(m.q) ? m.q.map((q) => Number(q) || 0) : [],
    w: Array.isArray(m.w) ? m.w.slice(0, 12).filter(isRecord).map(readViewer) : null,
    s: Array.isArray(m.s) ? [Number(m.s[0]), Number(m.s[1])] : undefined,
  };
}

const readViewer = (v: Record<string, unknown>): Viewer => ({
  p: String(v.p || '').slice(0, 64),
  n: clean(v.n),
});

/** Is this piece i of z of something that comes in so many pieces? */
const isPiece = (m: Record<string, unknown>): boolean =>
  Number.isInteger(m.n) &&
  Number.isInteger(m.z) &&
  Number.isInteger(m.i) &&
  (m.z as number) > 0 &&
  (m.z as number) < 400 &&
  (m.i as number) >= 0 &&
  (m.i as number) < (m.z as number) &&
  typeof m.d === 'string';

export type HeardLobby = NonNullable<ReturnType<typeof readLobby>>;
export type Heard = Exclude<Message, Lobby> | HeardLobby;

/** A message as it should be, or null. */
export function readMessage(m: unknown): Heard | null {
  if (!isRecord(m)) {
    return null;
  }
  switch (m.t) {
    case 'lob':
      return readLobby(m);
    case 'hi':
      return {
        t: 'hi',
        n: clean(m.n),
        g: String(m.g || '').slice(0, 32),
        x: String(m.x || '').slice(0, 64),
        f: m.f as FactionId, // whoever greets them picks it from the table
        m: whole(m.m, 1, SEATS, 0),
        r: !!m.r,
        v: whole(m.v, 1, 999, OLD_LAND),
      };
    case 'bye':
      return { t: 'bye' };
    case 'N':
      return { t: 'N', a: whole(m.a, 0, LONG, 0), b: whole(m.b, 0, LONG, 0) };
    case 'L':
      return Array.isArray(m.c) ? { t: 'L', c: m.c } : null;
    case 'C':
      return Array.isArray(m.c) ? { t: 'C', c: m.c.filter(isOrder) } : null;
    case 'A':
      return {
        t: 'A',
        at: whole(m.at, 0, LONG, 0),
        top: whole(m.top, 0, LONG, 0),
        h: Array.isArray(m.h) ? [Number(m.h[0]), Number(m.h[1])] : undefined,
      };
    case 'SN':
      return {
        t: 'SN',
        n: Number(m.n),
        miss: Array.isArray(m.miss)
          ? m.miss.filter((i): i is number => Number.isInteger(i)).slice(0, 60)
          : null,
      };
    case 'T':
      return readTurn(m);
    case 'S':
      return Array.isArray(m.to) && isPiece(m)
        ? {
            t: 'S',
            n: m.n as number,
            to: m.to.filter((s): s is number => Number.isInteger(s)),
            i: m.i as number,
            z: m.z as number,
            d: m.d as string,
          }
        : null;
    case 'W':
      return {
        t: 'W',
        n: clean(m.n),
        at: Number.isInteger(m.at) ? Math.max(-1, m.at as number) : null,
      };
    case 'V':
      return isPiece(m)
        ? { t: 'V', n: m.n as number, i: m.i as number, z: m.z as number, d: m.d as string }
        : null;
    default:
      return null;
  }
}
