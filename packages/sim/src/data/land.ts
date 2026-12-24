// How much land a battle gets, by the size the players choose.
import type { MapSizeId } from './ids.ts';
import type { Opponents } from './rules.ts';
import { MAP_SIZE, opponents } from './rules.ts';
import type { Named } from './types.ts';

export interface MapSizeDef extends Named {
  /** Tiles along one side, by number of opponents. */
  tiles: Record<Opponents, number>;
}

/** Small is the size every battle had before there was a choice. The others have 1.5 and 2 times as many tiles. */
export const MAP_SIZES: Record<MapSizeId, MapSizeDef> = {
  small: {
    name: 'Small',
    desc: 'Your enemies are close by.',
    tiles: MAP_SIZE,
  },
  standard: {
    name: 'Standard',
    desc: 'Room to explore, with treasure along the borders.',
    tiles: { 1: 98, 2: 118, 3: 132, 4: 147, 5: 162 },
  },
  large: {
    name: 'Large',
    desc: 'Long marches, and the most land to explore.',
    tiles: { 1: 113, 2: 136, 3: 153, 4: 170, 5: 187 },
  },
};

/**
 * Which rules lay out a map and set what depends on distance. 2 came with the choice of size. Without a number a
 * battle keeps the first rules, for saved battles from before that and for small maps, which play as they always have.
 */
export type LandRules = 2;

/** The land for a new battle. */
export function landFor(size: MapSizeId, foes: number): { size: number; land?: LandRules } {
  const tiles = MAP_SIZES[size].tiles[opponents(foes)];
  return size === 'small' ? { size: tiles } : { size: tiles, land: 2 };
}
