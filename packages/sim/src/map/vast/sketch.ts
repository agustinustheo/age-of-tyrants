// What the makers of the five kinds of land hand over: water and land as a drawing, and where everyone starts.
import type { Disc, Draft } from '../types.ts';
import type { Drawing } from './coast.ts';

/** Land in the water that nobody starts on. */
export interface Isle extends Disc {
  /** Someone's home, one all can fight for, or one of those that everybody has beside their own. */
  rank: 'home' | 'middle' | 'own';
}

/**
 * Draws a map, or gives up when it is not fair or the land falls apart. `fate`, from 0 to 1, chooses the plan. It stays
 * the same for a few drawings, or the plans that seldom work out would hardly ever be seen.
 */
export type Sketcher = (m: Draft, fate: number) => Sketch | null;

export interface Sketch {
  drawing: Drawing;
  isles: Isle[];
  /** Everyone starts on an island. */
  sea: boolean;
  /** Everyone can walk to the others. */
  joined: boolean;
  /** Tiles the ground rises here, on top of what the hills do. */
  rise?: (x: number, z: number) => number;
  /** Trees like it here, or stay away. */
  woods?: (x: number, z: number) => number;
}
