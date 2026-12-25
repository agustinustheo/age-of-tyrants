// What the player's orders look like on the ground: flags, rings, and buildings about to be placed.
import { U as UNI } from '@tyrants/models';
import type { BuildingId, World } from '@tyrants/sim';
import { BUILDINGS, FACTIONS, WATER_Y } from '@tyrants/sim';
import { rgbOf } from './projection.ts';
import { BF } from './sprites/frames.ts';
import type { View } from './view.ts';

/** A building that would be placed here. */
export interface Ghost {
  type: BuildingId;
  tx: number;
  tz: number;
  rot: 0 | 1;
  ok: boolean;
}
/** A ring that shrinks where an order was given. */
export interface OrderMark {
  x: number;
  z: number;
  c: string;
  t: number;
}
/** Seconds that ring lasts. */
export const MARK_TIME = 0.55;
/** A circle that shows how far something shoots. */
export type Reach = [x: number, y: number, z: number, r: number];

export function drawFlag(v: View, w: World, x: number, z: number, c: string): void {
  const y = Math.max(WATER_Y, w.height(x, z));
  v.fx.line(x, y, z, x, y + 1, z, '#5a3a22', 2);
  const f = Math.sin(UNI.uTime.value * 5) * 0.04;
  for (let i = 0; i < 6; i++) {
    v.fx.line(x, y + 1 - i * 0.05, z, x + 0.3, y + 0.97 - i * 0.05 + f, z - 0.3, c, 3);
  }
}

export function drawOrderMarks(v: View, w: World, marks: readonly OrderMark[]): void {
  for (const m of marks) {
    v.ring.add(
      m.x,
      Math.max(WATER_Y, w.height(m.x, m.z)),
      m.z,
      0.5 * (1 - m.t / MARK_TIME) + 0.1,
      m.c,
    );
  }
}

export function drawGhosts(v: View, w: World, ghosts: readonly Ghost[]): void {
  const p = w.players[v.me];
  // those in front first: they hide the others, so that a line of walls is no thicker where two of them meet
  for (const g of [...ghosts].sort((a, b) => b.tx + b.tz - a.tx - a.tz)) {
    const d = BUILDINGS[g.type];
    const W = g.rot ? d.d : d.w;
    const D = g.rot ? d.w : d.d;
    const x = g.tx + W / 2;
    const z = g.tz + D / 2;
    const y = d.water ? 0 : w.height(x, z);
    v.building(g.type, FACTIONS[p.faction].style, g.rot)
      .as('plan')
      .add(x, y, z, BF.full, rgbOf(p.color), 0.5, 0.65, g.ok ? 0 : 0.7);
    v.plot.add(x, Math.max(y, WATER_Y), z, W, g.ok ? '#8dff9a' : '#ff4a35', D);
    if (d.range) {
      v.reach = [x, y, z, (p.bs[g.type].range ?? 0) + W / 2];
    }
  }
}
