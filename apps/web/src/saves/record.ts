// What the lists show about a saved battle without opening it, and the ways saving can fail.
import type { DifficultyId, FactionId, MapId, SaveFault, SavedWorld, World } from '@tyrants/sim';
import { AGES, FACTIONS, MAPS } from '@tyrants/sim';
import { allComputers } from '../watch/names.ts';

/** Who else is in the battle. */
export interface OtherPlayer {
  name: string;
  faction: FactionId;
  ally: boolean;
}
export interface About {
  map: MapId;
  /** The player's own. */
  faction: FactionId;
  age: number;
  /** Seconds played. */
  time: number;
  others: OtherPlayer[];
  level: DifficultyId | null;
  /** Only computer players fight, and everyone is in `others` but the first. */
  watched?: true;
}

export interface SaveInfo {
  id: string;
  /** All saves of one battle share this. */
  battle: string;
  /** Saves made by hand stay until the player deletes them. Autosaves replace each other. */
  kind: 'hand' | 'auto';
  name: string;
  /** Milliseconds. */
  when: number;
  /** For an autosave: seconds played when this one was first made. It is brought up to date for a while. */
  since: number;
  /** Of the game that made it, and of its format. */
  version: string;
  format: number;
  /** null when it could not be read. */
  about: About | null;
  /** A small picture as a data: address, or nothing. */
  picture: string;
  /** What was wrong when it was last opened. */
  fault?: SaveFault;
}

/** A battle as it is stored, with where the camera was. */
export interface StoredBattle extends SavedWorld {
  when?: number;
  cam?: unknown;
  /** For a battle that is watched: its time limit and how it went so far. */
  show?: unknown;
}

/**
 * full: no room. blocked: the browser said no. gone: it is not there any more. foreign: a file with something else.
 * large: a file far bigger than a battle.
 */
export type Trouble = SaveFault | 'full' | 'blocked' | 'gone' | 'foreign' | 'large';
export class SaveError extends Error {
  readonly why: Trouble;
  constructor(why: Trouble, cause?: unknown) {
    super(`Saved battles: ${why}`, { cause });
    this.why = why;
  }
}
export const troubleOf = (e: unknown): Trouble => (e instanceof SaveError ? e.why : 'blocked');

export function describe(w: World, me = 1): About {
  const watched = allComputers(w.cfg);
  const p = w.players[watched ? 1 : me];
  const others = w.players.slice(1).filter((q) => q !== p);
  return {
    map: w.cfg.map,
    faction: p.faction,
    age: p.age,
    time: w.time,
    others: others.map((q) => ({ name: q.name, faction: q.faction, ally: !w.foe(p.id, q.id) })),
    level: others.find((q) => q.aiLevel)?.aiLevel ?? null,
    ...(watched && { watched, age: Math.max(...w.players.map((q) => q.age)) }),
  };
}

/** Names from a later version of the game are not in the tables. */
const nameIn = (table: Partial<Record<string, { name: string }>>, id: string): string =>
  table[id]?.name ?? 'Unknown';
export const factionName = (f: string): string => nameIn(FACTIONS, f);
export const placeName = (a: About): string =>
  `${a.watched ? 'Watched battle' : factionName(a.faction)} on ${nameIn(MAPS, a.map)}`;
export const ageName = (a: About): string => AGES[a.age] ?? 'Unknown age';

/** The name a save gets when the player does not think of one. */
export function freshName(a: About | null, taken: readonly SaveInfo[]): string {
  const name = a ? placeName(a) : 'Old battle';
  const used = new Set(taken.map((s) => s.name));
  let n = 1;
  while (used.has(n > 1 ? `${name} ${n}` : name)) {
    n++;
  }
  return n > 1 ? `${name} ${n}` : name;
}

/** An id nobody can have by accident. Browsers have no randomUUID on plain http addresses. */
export const newId = (): string =>
  Array.from(crypto.getRandomValues(new Uint8Array(9)), (v) =>
    v.toString(36).padStart(2, '0'),
  ).join('');
