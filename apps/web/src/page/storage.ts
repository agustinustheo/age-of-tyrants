// Everything the game keeps in this browser. All names start with "tyrants.", and old ones must stay readable.
//
// Known weaknesses, for whoever works on saves:
// - Settings are not checked. An unknown faction or map in them makes "New battle" do nothing.
// - A saved battle is only checked to be JSON. One that does not open keeps its button on the title screen.
// - There is one saved battle, and Game.finish removes it at the end of every battle.
import { clean, isCode, isRecord } from '@tyrants/net';
import type { DifficultyId, FactionId, MapId, SavedWorld, StartId } from '@tyrants/sim';

const SAVE = 'tyrants.save';
const OPTIONS = 'tyrants.opt';
const VOLUME = 'tyrants.vol';
const WHEEL = 'tyrants.wheel';
const SEAT = 'tyrants.seat';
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
  foes: number;
  diff: DifficultyId;
  start: StartId;
  teams: 'ffa' | 'ally' | 'one';
  speed: number;
  /** Not kept: every visit starts with a new one. */
  seed: number;
}
const DEFAULTS: Options = {
  faction: 'iron',
  map: 'plains',
  foes: 1,
  diff: 'easy',
  start: 'standard',
  teams: 'ffa',
  speed: 1.5,
  seed: 7,
};
export const newSeed = (): number => (1 + Math.random() * 99999) | 0;

export function readOptions(): Options {
  const o = { ...DEFAULTS, ...record(read(OPTIONS)) } as Options;
  return { ...o, foes: Number(o.foes), speed: Number(o.speed), seed: newSeed() };
}
export const writeOptions = (o: Options): boolean => write(OPTIONS, o);

// ---- the saved battle
export interface StoredBattle extends SavedWorld {
  /** When it was saved, and where the camera was. */
  when?: number;
  cam?: [x: number, z: number];
}
export const readBattle = (): StoredBattle | null => read(SAVE) as StoredBattle | null;
export const writeBattle = (s: StoredBattle): boolean => write(SAVE, s);
export const removeBattle = (): boolean => write(SAVE, null);

// ---- sound and mouse
export interface Volume {
  fx: number;
  music: number;
}
export const readVolume = (): Volume => ({ fx: 0.7, music: 0.45, ...record(read(VOLUME)) });
export const writeVolume = (v: Volume): boolean => write(VOLUME, v);
export const readWheel = (): boolean => !!read(WHEEL);
export const writeWheel = (reversed: boolean): boolean => write(WHEEL, reversed);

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

/** The place in a battle between friends, to return to after a reload. */
export interface HeldSeat {
  code: string;
  /** Secret: it proves who owns the seat. */
  key: string;
  /** When the battle began. It is offered for three hours. */
  t: number;
}
export function readSeat(): HeldSeat | null {
  const s = record(read(SEAT, session) || read(SEAT));
  const t = Number(s.t);
  return s.key && isCode(String(s.code)) && Date.now() - t < 3 * 36e5
    ? { code: String(s.code), key: String(s.key), t }
    : null;
}
export function writeSeat(s: HeldSeat | null): void {
  write(SEAT, s);
  write(SEAT, s, session);
}
