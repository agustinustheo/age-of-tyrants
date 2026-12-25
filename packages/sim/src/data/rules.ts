// Ages, formations, stances, maps and difficulty.
import type {
  Age,
  DifficultyId,
  FormationId,
  MapId,
  ResourceKey,
  StanceId,
  TechId,
} from './ids.ts';
import type { DifficultyDef, MapDef, Named } from './types.ts';

export const AGES: readonly string[] = ['Nesting Age', 'Feather Age', 'Fang Age', 'Tyrant Age'];
/** The technology that ends each age. */
export const NEXT_AGE: Record<Age, TechId | null> = {
  0: 'age1',
  1: 'age2',
  2: 'age3',
  3: null,
};

export const RES: Record<ResourceKey, string> = { f: 'Food', w: 'Wood', g: 'Gold', s: 'Stone' };

export const FORMATIONS: Record<FormationId, Named> = {
  line: { name: 'Line', desc: 'Broad ranks: melee in front, ranged behind, siege at the rear.' },
  box: { name: 'Box', desc: 'Sturdy units outside, archers, shamans and siege inside.' },
  stagger: {
    name: 'Spread',
    desc: 'Wide gaps. A bomb or rock still hurts whoever it lands on, but few others. Weak against infantry up close.',
  },
  flank: {
    name: 'Flank',
    desc: 'Two wings with a wide gap between them, to strike from both sides.',
  },
};

export const STANCES: Record<StanceId, Named> = {
  aggressive: { name: 'Aggressive', desc: 'Chase any enemy in sight.' },
  defensive: { name: 'Defensive', desc: 'Engage nearby enemies, then return to post.' },
  stand: { name: 'Stand ground', desc: 'Never move; attack only what comes in range.' },
  passive: { name: 'No attack', desc: 'Hold fire.' },
};

/** Computer and human opponents one battle can have. There is no battle without any. */
export type Opponents = 1 | 2 | 3 | 4 | 5;

/** Tiles along one side of the map, by number of opponents. */
export const MAP_SIZE: Record<Opponents, number> = { 1: 80, 2: 96, 3: 108, 4: 120, 5: 132 };

/** The number of opponents a map is made for, whatever was asked. */
export function opponents(n: number): Opponents {
  return Math.max(1, Math.min(5, Math.floor(n) || 1)) as Opponents;
}

export const MAPS: Record<MapId, MapDef> = {
  plains: {
    name: 'Golden Steppe',
    desc: 'Open grassland and scattered woods. Fast raids, early battles.',
    biome: 'steppe',
  },
  river: {
    name: 'The Long River',
    desc: 'A winding river with shallow fords splits the land. Boats and crocodiles matter.',
    biome: 'forest',
  },
  isles: {
    name: 'Shattered Isles',
    desc: 'Islands in an open sea. Win with ships, by swimming, or from the sky.',
    biome: 'forest',
  },
  dunes: {
    name: 'Dune Sea',
    desc: 'Desert with little water and little wood. Gold is plentiful.',
    biome: 'desert',
  },
  fjord: {
    name: 'Frostfjord',
    desc: 'Snowbound pine forest along deep, cold water. Ships matter here.',
    biome: 'snow',
  },
};

export const DIFFICULTY: Record<DifficultyId, DifficultyDef> = {
  easy: {
    name: 'Squire',
    desc: 'Slow and peaceful. Good for a first battle.',
    apm: 18,
    react: 8,
    eco: 0.65,
    vills: 22,
    army: 10,
    think: 2.6,
    start: 0,
    calm: 840,
    grow: 1,
    bands: true,
    most: 14,
    troops: 6,
  },
  normal: {
    name: 'Knight',
    desc: 'An even fight. Plays by the same rules as you.',
    apm: 21,
    react: 4,
    eco: 1,
    vills: 42,
    army: 16,
    think: 2.4,
    start: 0,
  },
  hard: {
    name: 'Warlord',
    desc: 'A strong player with the same rules as you. Hard to beat.',
    apm: 40,
    react: 2.5,
    keen: true,
    eco: 1,
    vills: 62,
    army: 22,
    think: 1.2,
    start: 0,
  },
  brutal: {
    name: 'Tyrant',
    desc: 'Unfair: gathers, trains and researches 40% faster and starts richer.',
    apm: 120,
    react: 1.2,
    keen: true,
    eco: 1.4,
    vills: 78,
    army: 28,
    think: 0.6,
    start: 300,
  },
};
