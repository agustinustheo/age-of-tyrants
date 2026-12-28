// What each player can see.
import { BUILDINGS } from './data/buildings.ts';
import { hypot } from './exact.ts';
import { forNear } from './space.ts';
import type { Entity, Player } from './types.ts';
import type { World } from './world.ts';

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

/** The rows of a round patch, remembered by half-tile radius as flat [row, half] pairs. */
function circle(world: World, key: number): Int16Array {
  let c = world.circles[key];
  if (!c) {
    const R = key / 2;
    const o: number[] = [];
    for (let b = -Math.ceil(R); b <= R; b++) {
      o.push(b, Math.floor(Math.sqrt(Math.max(0, R * R - b * b))));
    }
    c = world.circles[key] = new Int16Array(o);
  }
  return c;
}

function stamp(world: World, cx: number, cz: number, r: number, v: Uint8Array, e: Uint8Array) {
  const N = world.N;
  const c = circle(world, Math.round(r * 2));
  const x = cx | 0;
  const z = cz | 0;
  for (let k = 0; k < c.length; k += 2) {
    const q = z + c[k];
    if (q < 0 || q >= N) {
      continue;
    }
    const w = c[k + 1];
    const row = q * N;
    const end = row + (x + w < N ? x + w : N - 1);
    for (let a = row + (x > w ? x - w : 0); a <= end; a++) {
      v[a] = 1;
      e[a] = 1;
    }
  }
}

export function updateSight(world: World, p: Player): void {
  const { N, units, blds, players } = world;
  const e = p.exp;
  const team = p.team;
  const cache = (world.bVis[p.id] ??= { ver: -1, vis: new Uint8Array(N * N) });
  if (cache.ver !== world.bVer) {
    cache.vis.fill(0);
    for (const b of blds) {
      if (players[b.owner].team === team) {
        stamp(world, b.x, b.z, b.done ? world.S(b).los + b.w / 2 : 2, cache.vis, e);
      }
    }
    cache.ver = world.bVer;
  }
  const v = p.vis;
  v.set(cache.vis);
  for (let i = 0; i < units.length; i++) {
    const u = units[i];
    if (u.owner && !u.dead && !u.inside && players[u.owner].team === team) {
      const d = u._s ?? world.S(u);
      stamp(world, u.x, u.z, d.los, v, e);
      if (u.owner === p.id && d.stealth) {
        let seen = world.tick - (u.lastAtk ?? -999) < 70;
        if (!seen) {
          forNear(world, u.x, u.z, 2.4, (w) => {
            if (w.owner && players[w.owner].team !== team) {
              seen = true;
            }
          });
        }
        if (!seen) {
          for (const b of blds) {
            if (
              (b._s ?? BUILDINGS[b.type]).arrows &&
              players[b.owner].team !== team &&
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
  if (!world.cfg.players[p.id - 1].ai) {
    for (const b of blds) {
      if (sees(world, p.id, b)) {
        b.known = (b.known ?? 0) | (1 << p.id);
      }
    }
  } // one bit for each person who has seen it
}
