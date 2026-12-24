// What each player can see.
import { BUILDINGS } from './data/buildings.ts';
import { UNITS } from './data/units.ts';
import { hypot } from './exact.ts';
import { forNear } from './space.ts';
import type { Entity, Player } from './types.ts';
import type { World } from './world.ts';

export type CircleRow = [row: number, half: number];

export function sees(world: World, pid: number, t: Entity): boolean {
  const p = world.players[pid];
  if (!p.vis) {
    return true;
  }
  if (t.k === 'u' && t.hid && world.foe(pid, t.owner)) {
    return false;
  }
  const N = world.N;
  if (t.k === 'b') {
    for (let z = t.tz; z < t.tz + t.d; z++) {
      for (let x = t.tx; x < t.tx + t.w; x++) {
        if (p.vis[z * N + x]) {
          return true;
        }
      }
    }
    return false;
  }
  return !!p.vis[(t.z | 0) * N + (t.x | 0)];
}

/** The rows of a round patch, remembered by radius. */
function circle(world: World, R: number): CircleRow[] {
  return (world.circles[R] ||= (() => {
    const o: CircleRow[] = [];
    for (let b = -Math.ceil(R); b <= R; b++) {
      const w = Math.floor(Math.sqrt(Math.max(0, R * R - b * b)));
      o.push([b, w]);
    }
    return o;
  })());
}

export function updateSight(world: World, p: Player): void {
  const { N } = world;
  const v = p.vis.fill(0);
  const e = p.exp;
  const disc = (cx: number, cz: number, r: number) => {
    const c = circle(world, Math.round(r * 2) / 2);
    const x = cx | 0;
    const z = cz | 0;
    for (const [b, w] of c) {
      const q = z + b;
      if (q < 0 || q >= N) {
        continue;
      }
      const a0 = Math.max(0, x - w);
      const a1 = Math.min(N - 1, x + w);
      for (let a = a0; a <= a1; a++) {
        v[q * N + a] = 1;
        e[q * N + a] = 1;
      }
    }
  };
  for (const u of world.units) {
    if (u.owner && !u.dead && !u.inside && world.players[u.owner].team === p.team) {
      disc(u.x, u.z, world.S(u).los);
      if (u.owner === p.id && UNITS[u.type].stealth) {
        let seen = world.tick - (u.lastAtk ?? -999) < 70;
        if (!seen) {
          forNear(world, u.x, u.z, 2.4, (w) => {
            if (w.owner && world.foe(w.owner, u.owner)) {
              seen = true;
            }
          });
        }
        if (!seen) {
          for (const b of world.blds) {
            if (
              BUILDINGS[b.type].arrows &&
              world.foe(b.owner, u.owner) &&
              hypot(b.x - u.x, b.z - u.z) < 5
            ) {
              seen = true;
              break;
            }
          }
        }
        u.hid = !seen;
      }
    }
  }
  for (const b of world.blds) {
    if (world.players[b.owner].team === p.team) {
      disc(b.x, b.z, b.done ? world.S(b).los + b.w / 2 : 2);
    }
  }
  if (!world.cfg.players[p.id - 1].ai) {
    for (const b of world.blds) {
      if (sees(world, p.id, b)) {
        b.known = (b.known ?? 0) | (1 << p.id);
      }
    }
  } // one bit for each person who has seen it
}
