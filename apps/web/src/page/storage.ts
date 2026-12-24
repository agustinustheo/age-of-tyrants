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
/** The player has left the battle, but may come back to it. This tab does not go there by itself any more. */
export const setSeatAside = (): boolean => write(SEAT, null, session);
export function writeSeat(s: HeldSeat | null): void {
  write(SEAT, s);
  write(SEAT, s, session);
}
