// Everything the game keeps in this browser. All names start with "tyrants.", and old ones must stay readable.
// Saved battles are too large for this and live in IndexedDB: see ../saves.
import { clean, isCode, isRecord, isSpeed, isStart, pick, whole } from '@tyrants/net';
import type { DifficultyId, FactionId, Focus, MapId, MapSizeId, StartId } from '@tyrants/sim';
import { DIFFICULTY, FACTIONS, FOCUSES, MAP_SIZES, MAPS } from '@tyrants/sim';

const OLD_SAVE = 'tyrants.save';
const LEAVING = 'tyrants.leaving';
const OPTIONS = 'tyrants.opt';
const WATCH = 'tyrants.watch';
const VOLUME = 'tyrants.vol';
const WHEEL = 'tyrants.wheel';
const WORK = 'tyrants.work';
const SEAT = 'tyrants.seat';
const WATCHED = 'tyrants.watching';
const NAME = 'tyrants.name';
const SHARE = 'tyrants.share';

function read(k: string, from: () => Storage = () => localStorage): unknown {
  try {
    return JSON.parse(from().getItem(k) ?? 'null');
  } catch {
    return null;
  }
}

/** False when the browser blocks storage or has run out of it. null removes what is there. */
function write(k: string, v: unknown, to: () => Storage = () => localStorage): boolean {
  try {
    if (v === null) {
      to().removeItem(k);
    } else {
      to().setItem(k, JSON.stringify(v));
    }
    return true;
  } catch {
    return false;
  }
}
const session = () => sessionStorage;
const record = (v: unknown): Record<string, unknown> => (isRecord(v) ? v : {});

// ---- the choices for a new battle
export interface Options {
  faction: FactionId;
  map: MapId;
  size: MapSizeId;
  foes: number;
  diff: DifficultyId;
  start: StartId;
  /** Everyone for themselves, or two sides of the same size. */
  teams: 'ffa' | 'even';
  speed: number;
  /** Not kept: every visit starts with a new one. */
  seed: number;
}
const DEFAULTS: Options = {
  faction: 'iron',
  map: 'plains',
  size: 'standard',
  foes: 1,
  diff: 'easy',
  start: 'standard',
  teams: 'ffa',
  speed: 1.5,
  seed: 7,
};
export const newSeed = (): number => (1 + Math.random() * 99999) | 0;

const TEAMS: Record<Options['teams'], 1> = { ffa: 1, even: 1 };
/** One ally, and all against the player: older versions had these instead of even teams. */
const OLD_TEAMS: readonly unknown[] = ['ally', 'one'];

/** Anything this version does not know falls back to the usual choice. */
export function readOptions(): Options {
  const o = record(read(OPTIONS));
  const speed = Number(o.speed);
  return {
    faction: pick(FACTIONS, o.faction, DEFAULTS.faction),
    map: pick(MAPS, o.map, DEFAULTS.map),
    size: pick(MAP_SIZES, o.size, DEFAULTS.size),
    foes: whole(Number(o.foes), 1, 5, DEFAULTS.foes),
    diff: pick(DIFFICULTY, o.diff, DEFAULTS.diff),
    start: isStart(o.start) ? o.start : DEFAULTS.start,
    teams: OLD_TEAMS.includes(o.teams) ? 'even' : pick(TEAMS, o.teams, DEFAULTS.teams),
    speed: isSpeed(speed) ? speed : DEFAULTS.speed,
    seed: newSeed(),
  };
}
export const writeOptions = (o: Options): boolean => write(OPTIONS, o);

/** What villagers without an order do in a new battle: as in the last one, and Balanced for a new player. */
export function readWork(): Focus | null {
  const v = read(WORK);
  return v === 'off' ? null : (FOCUSES.find((f) => f === v) ?? 'balanced');
}
export const writeWork = (f: Focus | null): boolean => write(WORK, f ?? 'off');

// ---- the choices for a battle to watch
/** The longest a battle may take, in minutes. 0 for as long as it wants. */
export const TIME_LIMITS = [0, 30, 60, 90] as const;
export type TimeLimit = (typeof TIME_LIMITS)[number];
export interface WatchSeat {
  faction: FactionId | 'random';
  level: DifficultyId;
  /** Those with the same number fight side by side. */
  side: number;
}
export interface WatchOptions {
  map: MapId;
  size: MapSizeId;
  start: StartId;
  /** Minutes. */
  limit: TimeLimit;
  /** How many of the seats play. */
  players: number;
  /** Always six, so that a seat keeps its choices while it is not used. */
  seats: WatchSeat[];
}
const WATCH_SEATS = 6;

export function readWatch(): WatchOptions {
  const o = record(read(WATCH));
  const seats = Array.isArray(o.seats) ? o.seats.map(record) : [];
  const limit = TIME_LIMITS.find((m) => m === o.limit);
  return {
    map: pick(MAPS, o.map, 'plains'),
    size: pick(MAP_SIZES, o.size, 'standard'),
    start: isStart(o.start) ? o.start : 'standard',
    limit: limit ?? 90,
    players: whole(Number(o.players), 2, WATCH_SEATS, 4),
    seats: Array.from({ length: WATCH_SEATS }, (_, i) => ({
      faction: pick({ ...FACTIONS, random: 1 }, seats[i]?.faction, 'random'),
      level: pick(DIFFICULTY, seats[i]?.level, 'hard'),
      side: whole(Number(seats[i]?.side), 1, WATCH_SEATS, i + 1),
    })),
  };
}
export const writeWatch = (o: WatchOptions): boolean => write(WATCH, o);

// ---- battles on their way to the saves
/** The one battle the game used to keep here, as text. It is moved to the saves once. */
export const oldBattle = noteAt(OLD_SAVE);
/**
 * The battle as it was when the page went out of sight, as text. Saving takes a moment that a closing page may not
 * have, and this does not. The next visit moves it to the saves.
 */
export const leavingBattle = noteAt(LEAVING);

export interface Note {
  read(): string | null;
  /** False when there is no room. null removes it. */
  write(text: string | null): boolean;
}
function noteAt(k: string): Note {
  return {
    read() {
      try {
        return localStorage.getItem(k);
      } catch {
        return null;
      }
    },
    write(text) {
      try {
        if (text === null) {
          localStorage.removeItem(k);
        } else {
          localStorage.setItem(k, text);
        }
        return true;
      } catch {
        return false;
      }
    },
  };
}

// ---- sound and mouse
export interface Volume {
  fx: number;
  music: number;
}
const loudness = (v: unknown, usual: number): number =>
  typeof v === 'number' && v >= 0 && v <= 1 ? v : usual;
export function readVolume(): Volume {
  const v = record(read(VOLUME));
  return { fx: loudness(v.fx, 0.7), music: loudness(v.music, 0.45) };
}
export const writeVolume = (v: Volume): boolean => write(VOLUME, v);
/** Older versions kept true or false, and had both the wrong way round on a Mac: there the choice starts afresh. */
export function readWheel(mac: boolean): boolean {
  const v = read(WHEEL);
  return v === 'reversed' || (v === true && !mac);
}
export const writeWheel = (reversed: boolean): boolean =>
  write(WHEEL, reversed ? 'reversed' : 'usual');

// ---- errors and statistics
/** Whether to send them. Without a choice, a browser that asks not to be followed is not. */
export function readSharing(): boolean {
  const choice = read(SHARE);
  if (typeof choice === 'boolean') {
    return choice;
  }
  const { doNotTrack, globalPrivacyControl } = navigator as Navigator & {
    globalPrivacyControl?: boolean;
  };
  return doNotTrack !== '1' && !globalPrivacyControl;
}
export const writeSharing = (on: boolean): boolean => write(SHARE, on);

// ---- playing with friends
export const readName = (): string => clean(read(NAME) || '');
export const writeName = (name: string): boolean => write(NAME, clean(name));

/** The place in a room or a battle with friends, to return to after a reload. */
export interface HeldSeat {
  code: string;
  /** Secret: it proves who owns the seat. */
  key: string;
  /** When this player was last there. It is offered for three hours after that. */
  t: number;
  /** The battle has not begun yet. Older versions kept only seats in a battle. */
  waiting?: boolean;
  /** The host's choices, to open the room again with. The match checks them. */
  rules?: Record<string, unknown>;
}
export function readSeat(): HeldSeat | null {
  return readTabSeat() ?? seatIn(read(SEAT));
}
/** The seat of the room or battle that this very tab is in. */
export const readTabSeat = (): HeldSeat | null => seatIn(read(SEAT, session));

function seatIn(v: unknown): HeldSeat | null {
  const s = record(v);
  const t = Number(s.t);
  return s.key && isCode(String(s.code)) && Date.now() - t < 3 * 36e5
    ? {
        code: String(s.code),
        key: String(s.key),
        t,
        ...(s.waiting === true && { waiting: true }),
        ...(isRecord(s.rules) && { rules: s.rules }),
      }
    : null;
}
/** The room with friends that this very tab watches. It is worth something for ten minutes after the page closed. */
export function readWatched(): string | null {
  const s = record(read(WATCHED, session));
  return isCode(String(s.code)) && Date.now() - Number(s.t) < 600_000 ? String(s.code) : null;
}
export const writeWatched = (code: string | null): boolean =>
  write(WATCHED, code && { code, t: Date.now() }, session);
/** The player has left the battle, but may come back to it. This tab does not go there by itself any more. */
export const setSeatAside = (): boolean => write(SEAT, null, session);
export function writeSeat(s: HeldSeat | null): void {
  write(SEAT, s);
  write(SEAT, s, session);
}
