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
 * Which rules lay out a map and set how computer players think about it. A battle keeps its number, so saved battles go
 * on as they were. Without a number it has the first rules, from before there was a choice of size.
 */
export type LandRules = 2 | 3 | 4;

export interface LandDef {
  /** Laid out with room to explore: distances depend on the size, and computer players cross the sea. */
  wide: boolean;
  /**
   * All waters have shoals along the shore, everyone on a dry map has a pond near home, and the villagers of computer
   * players fish.
   */
  fish: boolean;
}

export const FIRST_LAND: LandDef = { wide: false, fish: false };
export const LANDS: Record<LandRules, LandDef> = {
  2: { wide: true, fish: false },
  3: { wide: false, fish: true },
  4: { wide: true, fish: true },
};

export const landRules = (land: LandRules | undefined): LandDef =>
  land ? LANDS[land] : FIRST_LAND;

/** Small keeps the layout every battle had before there was a choice of size. */
const NEWEST: Record<MapSizeId, LandRules> = { small: 3, standard: 4, large: 4 };

/** The land for a new battle. */
export function landFor(size: MapSizeId, foes: number): { size: number; land: LandRules } {
  return { size: MAP_SIZES[size].tiles[opponents(foes)], land: NEWEST[size] };
}
