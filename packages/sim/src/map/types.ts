// What a finished map is, and what its makers share while it is made.
import type { MapId } from '../data/ids.ts';
import { hypot } from '../exact.ts';
import type { Point, ResourceType } from '../types.ts';
import type { Noise, Random } from './random.ts';

export const TER = { GRASS: 0, DIRT: 1, SAND: 2, SHALLOW: 3, WATER: 4, FOREST: 5 } as const;
export const WATER_Y = -0.2;

/** Something that stands on the map at the start: a resource, or an animal with its owner. */
export type ResourceThing = { t: Exclude<ResourceType, 'carcass'>; x: number; z: number };
export type AnimalThing = {
  t: 'proto' | 'pachy' | 'dryo' | 'wildRaptor';
  x: number;
  z: number;
  owner?: number;
};
export type Thing = ResourceThing | AnimalThing;

const ANIMALS: readonly string[] = [
  'proto',
  'pachy',
  'dryo',
  'wildRaptor',
] satisfies AnimalThing['t'][];
export const isAnimal = (thing: Thing): thing is AnimalThing => ANIMALS.includes(thing.t);

export interface GameMap {
  kind: MapId;
  seed: number;
  /** Tiles along one side. */
  N: number;
  /** One of TER for each tile. */
  ter: Uint8Array;
  /** Height of each corner between tiles, N + 1 along a side. */
  hgt: Float32Array;
  /** Where each player's town center goes. */
  starts: Point[];
  things: Thing[];
}

export interface Disc extends Point {
  r: number;
}

/** A map in the making. The order in which its makers draw from `R` is part of the map: change it and every seed changes. */
export interface Draft extends Omit<GameMap, 'hgt'> {
  players: number;
  /** Angle the starts are laid out from, and the river runs along. */
  spin: number;
  R: Random;
  /** Two fields of noise. */
  F: Noise;
  G: Noise;
  /** Tiles that are taken. */
  used: Uint8Array;
  /** Islands no one starts on. */
  extra: Disc[];
  /** Oases, ponds and tarns. */
  oases: Disc[];
  /** The pond near each start, on the dry maps. In the order of the starts. */
  homes: Disc[];
  /** Laid out by the rules for maps with room to explore. */
  wide: boolean;
  /** With fish along the shores, and ponds near home. */
  fish: boolean;
  /** Laid out by the rules for the largest maps. */
  vast: boolean;
}

export const inside = (m: Draft, x: number, z: number): boolean =>
  x >= 0 && z >= 0 && x < m.N && z < m.N;
export const isLand = (m: Draft, i: number): boolean =>
  m.ter[i] !== TER.WATER && m.ter[i] !== TER.SHALLOW;
/** Tiles to the nearest start. */
export function startDistance(m: Draft, x: number, z: number): number {
  let d = 1e9;
  for (const s of m.starts) {
    d = Math.min(d, hypot(x - s.x, z - s.z));
  }
  return d;
}

/** The start closest to a point, how far it is, and how much further the next one is. */
export function nearestStart(
  m: Draft,
  x: number,
  z: number,
): { p: number; d: number; margin: number } {
  let p = 0;
  let d = 1e9;
  let next = 1e9;
  m.starts.forEach((s, i) => {
    const e = hypot(x - s.x, z - s.z);
    if (e < d) {
      next = d;
      d = e;
      p = i;
    } else {
      next = Math.min(next, e);
    }
  });
  return { p, d, margin: next - d };
}
