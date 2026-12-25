// What depends on how far it is across the map.
import { landRules } from './data/land.ts';
import type { BattleConfig } from './types.ts';

export interface Limits {
  /** Tiles one search for a way may look at. A unit whose search ends early walks part of the way and tries again. */
  way: number;
  /** Seconds a computer player keeps a scout out. */
  scouting: number;
  /** Tiles from home at which a computer player still fetches wood, gold and stone. */
  fetch: number;
  /**
   * On a map with room to explore, a unit that cannot get to its goal walks to the closest tile it can reach without
   * searching everywhere first, and computer players work and fight across the sea.
   */
  wide: boolean;
  /** The villagers of computer players fish from the shore. */
  fish: boolean;
}

/** The first rules keep the numbers they always had: old battles must go on as they were. */
export function limitsOf(cfg: BattleConfig): Limits {
  const { wide, fish } = landRules(cfg.land);
  return wide
    ? { way: cfg.size * cfg.size, scouting: cfg.size * 13, fetch: cfg.size, wide, fish }
    : { way: 9000, scouting: 900, fetch: 60, wide, fish };
}
