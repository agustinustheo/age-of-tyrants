// Where the player is. Game.place holds one of these, and only Game changes it.
import type { WinReason } from '@tyrants/sim';

/** The screens in front of the battlefield. */
export type Menu = 'title' | 'setup' | 'saves' | 'friends' | 'room';

export interface Result {
  won: boolean;
  /** Missing when the player's own town fell and the battle goes on. 'time' ends only battles that are watched. */
  why?: WinReason | 'time';
}

export type Place =
  | { at: Menu }
  | { at: 'playing' | 'paused' }
  /** The battle is decided for this player. They may stay to watch the rest of it. */
  | { at: 'over' | 'watching'; result: Result };

export type BattlePlace = Exclude<Place, { at: Menu }>;

export const inBattle = (p: Place): p is BattlePlace =>
  p.at === 'playing' || p.at === 'paused' || isOver(p);
export const isOver = (p: Place): p is Extract<Place, { result: Result }> =>
  p.at === 'over' || p.at === 'watching';
