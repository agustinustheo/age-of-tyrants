// Something worth looking at, as the scout tells it to the director.
import type { Point } from '@tyrants/sim';

export type Kind =
  // fighting
  | 'fight'
  | 'siege'
  | 'raid'
  | 'stand'
  // armies on their way
  | 'march'
  | 'sail'
  // moments
  | 'fall'
  | 'defeat'
  | 'end'
  | 'age'
  | 'built'
  | 'first'
  // a Wonder or all relics being held
  | 'hold'
  // quiet life
  | 'relic'
  | 'build'
  | 'muster'
  | 'work'
  | 'town';

/** 0 quiet, 1 something is about to happen, 2 people fight. */
export type Heat = 0 | 1 | 2;

export interface Story extends Point {
  /** Stays the same as long as it is the same story. */
  key: string;
  kind: Kind;
  /** Tiles around the middle that matter. */
  r: number;
  /** Player numbers. The first one is who it is about. */
  who: number[];
  /** How interesting it is, 0 to 100. */
  score: number;
  /** The caption. */
  text: string;
  heat: Heat;
  /** Units in it. */
  n: number;
  /** For an army: seconds of battle until it meets someone. */
  eta?: number;
}
