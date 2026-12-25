// What lies on the field for a while: the fallen, felled trees and ruins.
import type { NatureModel, Rgb, UnitModel } from '@tyrants/models';
import type { BuildingId, FactionId, UnitId, World } from '@tyrants/sim';
import { UNITS, WATER_Y } from '@tyrants/sim';
import { WHITE } from './scenery.ts';
import { DIE, F, PER } from './sprites/frames.ts';
import { FLY } from './units.ts';
import type { View } from './view.ts';

/** A unit that falls, or lies. */
export interface Corpse {
  type: UnitId;
  look: UnitModel;
  x: number;
  z: number;
  /** Direction. */
  k: number;
  t: number;
  c: Rgb;
}
export interface FelledTree {
  k: NatureModel;
  n: number;
  x: number;
  z: number;
  t: number;
}
export interface Ruin {
  type: BuildingId;
  st: FactionId;
  rot: 0 | 1;
  x: number;
  y: number;
  z: number;
  w: number;
  t: number;
}

export function drawCorpses(v: View, w: World, dt: number): void {
  v.corpses = v.corpses.filter((c) => (c.t += dt) < 10);
  for (const c of v.corpses) {
    if (!v.inView(c.x, c.z, 5)) {
      continue;
    }
    const d = UNITS[c.type];
    const air = d.domain === 'air';
    const sea = d.domain === 'water';
    const T = air ? 0.8 : 0.5;
    const i = Math.min(DIE - 1, ((c.t / T) * DIE) | 0);
    const g = Math.max(WATER_Y, w.height(c.x, c.z));
    const f = Math.min(1, c.t / T);
    const [S, first] = v.unit(c.look, 0, c.k);
    S.add(
      c.x,
      air ? g + FLY * (1 - f * f) : sea ? WATER_Y - c.t * 0.1 : g,
      c.z,
      c.k * PER + F.die + i - first,
      c.c,
      -0.3,
      Math.min(1, (sea ? 3 - c.t : 10 - c.t) / 2.5),
    );
  }
}

export function drawFelledTrees(v: View, w: World, dt: number): void {
  v.fellers = v.fellers.filter((c) => (c.t += dt) < 14);
  for (const c of v.fellers) {
    if (!v.inView(c.x, c.z, 5)) {
      continue;
    }
    const y = w.height(c.x, c.z);
    if (c.t < 3) {
      v.nature(c.k, c.n).add(
        c.x,
        y,
        c.z,
        1 + Math.min(2, (c.t * 4.5) | 0),
        WHITE,
        0,
        Math.min(1, 3 - c.t),
      );
    }
    v.nature('stump', 0).add(c.x, y, c.z, 0, WHITE, -0.1);
  }
}
