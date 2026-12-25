// How much land a battle gets, by the size the players choose.
import type { MapSizeId } from './ids.ts';
import type { Opponents } from './rules.ts';
import { MAP_SIZE, opponents } from './rules.ts';
import type { Named } from './types.ts';

export interface MapSizeDef extends Named {
  /** Tiles along one side, by number of opponents. */
  tiles: Record<Opponents, number>;
}

/**
 * Small is the size every battle had before there was a choice. The others have 3 and 4 times as many tiles.
 * A size goes with the number of its land in NEWEST below: change the tiles only together with a new number, so that no
 * two versions of the game make different maps of the same choice without noticing.
 */
export const MAP_SIZES: Record<MapSizeId, MapSizeDef> = {
  small: {
    name: 'Small',
    desc: 'Your enemies are close by.',
    tiles: MAP_SIZE,
  },
  standard: {
    name: 'Standard',
    desc: 'Room for several towns, with treasure between you and your enemies.',
    tiles: { 1: 139, 2: 167, 3: 187, 4: 208, 5: 229 },
  },
  large: {
    name: 'Large',
    desc: 'Long marches, and the most land to explore.',
    tiles: { 1: 160, 2: 192, 3: 216, 4: 240, 5: 264 },
  },
};

/**
 * Which rules lay out a map and set how computer players think about it. A battle keeps its number, so saved battles go
 * on as they were. Without a number it has the first rules, from before there was a choice of size.
 */
export type LandRules = 2 | 3 | 4 | 5;

export interface LandDef {
  /** Laid out with room to explore: distances depend on the size, and computer players cross the sea. */
  wide: boolean;
  /**
   * All waters have shoals along the shore, everyone on a dry map has a pond near home, and the villagers of computer
   * players fish.
   */
  fish: boolean;
  /**
   * There is much more of it, and each seed draws a land of its own in `map/vast/`: homes do not lie on a ring, water
   * runs where it likes, and dry maps have few ponds. Finds lie together at places for a second town, there is a
   * treasure between the players, and ships and scouts get the time that the distances need.
   */
  vast: boolean;
}

export const FIRST_LAND: LandDef = { wide: false, fish: false, vast: false };
export const LANDS: Record<LandRules, LandDef> = {
  2: { wide: true, fish: false, vast: false },
  3: { wide: false, fish: true, vast: false },
  4: { wide: true, fish: true, vast: false },
  5: { wide: true, fish: true, vast: true },
};

export const landRules = (land: LandRules | undefined): LandDef =>
  land ? LANDS[land] : FIRST_LAND;

/** Small keeps the layout every battle had before there was a choice of size. */
const NEWEST: Record<MapSizeId, LandRules> = { small: 3, standard: 5, large: 5 };

/** The land for a new battle. */
export function landFor(size: MapSizeId, foes: number): { size: number; land: LandRules } {
  return { size: MAP_SIZES[size].tiles[opponents(foes)], land: NEWEST[size] };
}
