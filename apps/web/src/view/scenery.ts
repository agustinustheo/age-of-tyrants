// Grass, trees, mines, bushes, fish, relics and carcasses.
import type { NatureModel, Rgb } from '@tyrants/models';
import type { ResourceType, World } from '@tyrants/sim';
import { WATER_Y } from '@tyrants/sim';
import { BIOME } from './biomes.ts';
import { LOST } from './hidden.ts';
import { DIE, F, PER } from './sprites/frames.ts';
import { facing } from './units.ts';
import type { View } from './view.ts';

export const WHITE: Rgb = [1, 1, 1];
const PICTURE: Record<Exclude<ResourceType, 'tree' | 'carcass'>, NatureModel> = {
  berry: 'bush',
  gold: 'gold',
  stone: 'stone',
  fish: 'fish',
  relic: 'relic',
};

/** The model of a tree and which one of it, from its number between 0 and 1. */
export function treeOf(v: View, n: number): [model: NatureModel, variant: number] {
  const T = BIOME[v.biome].trees;
  return [T[((n * 97) | 0) % T.length], ((n * 31) | 0) % 3];
}

/** From further away tufts are only noise. */
const TUFTS = 0.45;

export function drawTufts(v: View, w: World): void {
  if (v.zoom < TUFTS) {
    return;
  }
  for (const c of v.tufts) {
    if (v.inView(c.x, c.z, 6)) {
      for (const t of c.L) {
        if (!w.occ[(t.z | 0) * w.N + (t.x | 0)]) {
          v.nature('tuft', t.v).add(t.x, t.y, t.z, 0, t.c);
        }
      }
    }
  }
}

export function drawResources(v: View, w: World, sel: ReadonlySet<number>, t: number): void {
  const N = w.N;
  const { exp } = w.players[v.me];
  for (const r of w.ress) {
    if (!v.inView(r.x, r.z, 3)) {
      continue;
    }
    if (!v.reveal && !exp[(r.z | 0) * N + (r.x | 0)]) {
      continue;
    }
    const n = r.v;
    const y = r.type === 'fish' ? WATER_Y : w.height(r.x, r.z);
    if (r.type === 'tree') {
      const [k, i] = treeOf(v, n);
      const X = r.x + (n - 0.5) * 0.3;
      const Z = r.z + (((n * 7) % 1) - 0.5) * 0.3;
      const S = v.nature(k, i);
      S.add(X, y, Z, 0, WHITE, n * 0.01);
      if (v.hover === r.id) {
        S.as('rim').add(X, y, Z, 0, WHITE);
      }
      v.shown.push({ e: r, k: 1, x: r.x, y, z: r.z, r: 0.3, d: 0.3, h: 1.6 });
    } else if (r.type === 'carcass') {
      const k = facing(r.dir || 0);
      const [s, first] = v.unit(r.a ?? 'dryo', 0, k);
      const f = k * PER + F.die + DIE - 1 - first;
      s.add(r.x, y, r.z, f, [0.75, 0.6, 0.5], -0.2);
      if (v.hover === r.id) {
        s.as('rim').add(r.x, y, r.z, f, WHITE);
      }
      v.shown.push({ e: r, k: 0.5, x: r.x, y, z: r.z, r: 0.5, d: 0.5, h: 0.5 });
    } else {
      const k = PICTURE[r.type];
      const S = v.nature(k, ((n * 31) | 0) % 3);
      const f = r.type === 'fish' ? ((t * 2 + n * 9) | 0) % 4 : 0;
      S.add(r.x, y, r.z, f, WHITE, n * 0.01);
      if (v.hover === r.id) {
        S.as('rim').add(r.x, y, r.z, f, WHITE);
      }
      const body = { id: r.id, x: r.x, z: r.z, r: 0.45, d: 0.45, h: 0.5, wild: true };
      if (r.type !== 'fish' && v.hidden.has(w, body, t)) {
        S.as('seen').add(r.x, y, r.z, f, WHITE, n * 0.01, LOST);
      }
      v.shown.push({
        e: r,
        k: r.type === 'relic' ? 0.2 : 0.6,
        x: r.x,
        y: y - 0.1,
        z: r.z,
        r: 0.5,
        d: 0.5,
        h: 0.6,
      });
    }
    if (sel.has(r.id)) {
      v.ring.add(r.x, Math.max(y, WATER_Y), r.z, 0.55, '#ffffff');
    }
  }
}
