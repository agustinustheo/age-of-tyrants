// How the panels show food, wood, gold and stone.
import type { ResourceKey, ResourceType } from '@tyrants/sim';
import type { Battle } from '../game/game.ts';
import type { Glyph } from '../page/glyphs.ts';
import { svg } from '../page/glyphs.ts';

/** In the order of the top bar. */
export const ORDER: readonly ResourceKey[] = ['w', 'f', 'g', 's'];
export const COLOR: Record<ResourceKey, string> = {
  f: '#e8705c',
  w: '#c58a4e',
  g: '#f0c542',
  s: '#b9bcc0',
};
export const GLYPH: Record<ResourceKey, Glyph> = { f: 'food', w: 'wood', g: 'gold', s: 'stone' };
export const symbol = (k: ResourceKey): string => svg(GLYPH[k], COLOR[k]);
/** What each thing on the ground gives. */
export const GIVES: Record<Exclude<ResourceType, 'relic'> | 'farm', ResourceKey> = {
  tree: 'w',
  berry: 'f',
  carcass: 'f',
  farm: 'f',
  fish: 'f',
  gold: 'g',
  stone: 's',
};
/** Villagers and boats at work on each. */
export type Workers = Record<ResourceKey, number>;

export function countWorkers(g: Battle): { workers: Workers; idle: number } {
  const workers: Workers = { f: 0, w: 0, g: 0, s: 0 };
  let idle = 0;
  for (const u of g.w.units) {
    if (u.owner === g.me && (u.type === 'villager' || u.type === 'fishingShip')) {
      if (!u.ord && !u.inside) {
        idle++;
      }
      if (u.ord?.t === 'gather') {
        workers[GIVES[u.ord.res]]++;
      }
    }
  }
  return { workers, idle };
}
