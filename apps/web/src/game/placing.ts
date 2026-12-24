// Choosing the spot for a new building.
import type { BuildingId } from '@tyrants/sim';
import { BUILDINGS } from '@tyrants/sim';
import { play } from '../audio/play.ts';
import type { Ghost } from '../view/marks.ts';
import type { Battle, Mode } from './game.ts';

type BuildMode = Extract<Mode, { t: 'build' }>;

/** Walls are drawn as a line, anything else is put down with one click. */
export const isLine = (type: BuildingId): boolean =>
  !!BUILDINGS[type].wall && !BUILDINGS[type].gate;

/** The tiles for the building under the cursor. */
export function plan(g: Battle, mode: BuildMode, mx: number, my: number): Ghost[] {
  const { type, rot, from } = mode;
  const d = BUILDINGS[type];
  const p = g.v.ground(mx, my);
  const W = rot ? d.d : d.w;
  const D = rot ? d.w : d.d;
  const w = g.w;
  const ok = (x: number, z: number) => w.canPlace(type, x, z, rot, g.me);
  if (isLine(type) && from) {
    const x1 = p.x | 0;
    const z1 = p.z | 0;
    const out: Ghost[] = [];
    let [x, z] = from;
    const sx = Math.sign(x1 - x);
    const sz = Math.sign(z1 - z);
    const n = Math.min(60, Math.max(Math.abs(x1 - x), Math.abs(z1 - z)));
    const dx = Math.abs(x1 - x);
    const dz = Math.abs(z1 - z);
    let e = 0;
    for (let i = 0; i <= n; i++) {
      out.push({ type, tx: x, tz: z, rot, ok: ok(x, z) });
      if (dx >= dz) {
        x += sx;
        e += dz;
        if (e * 2 >= dx && dz) {
          e -= dx;
          z += sz;
          if (i < n) {
            out.push({ type, tx: x - sx, tz: z, rot, ok: ok(x - sx, z) });
          }
        }
      } else {
        z += sz;
        e += dx;
        if (e * 2 >= dz && dx) {
          e -= dz;
          x += sx;
          if (i < n) {
            out.push({ type, tx: x, tz: z - sz, rot, ok: ok(x, z - sz) });
          }
        }
      }
    }
    return out;
  }
  const tx = Math.round(p.x - W / 2);
  const tz = Math.round(p.z - D / 2);
  return [{ type, tx, tz, rot, ok: ok(tx, tz) }];
}

/** Orders the buildings that fit. With `keep` the player goes on placing. */
export function place(g: Battle, list: readonly Ghost[], keep: boolean): void {
  const first = list[0];
  if (!first) {
    return;
  }
  const at = list.filter((q) => q.ok);
  const why = at.length
    ? g.cmd([
        'place',
        first.type,
        first.rot,
        at.flatMap((q) => [q.tx, q.tz]),
        g
          .mineUnits()
          .filter((u) => u.type === 'villager')
          .map((u) => u.id),
        keep,
      ])
    : BUILDINGS[first.type].water
      ? 'Docks go on a shoreline, mostly over water.'
      : 'There is no room there.';
  if (typeof why === 'string') {
    g.say(why, 'no');
  } else {
    play('build');
    if (!keep) {
      g.setMode(null);
    }
  }
  if (g.mode?.t === 'build') {
    g.mode.from = null;
  }
}
