// Where buildings fit.
import { BUILDINGS } from './data/buildings.ts';
import type { BuildingId } from './data/ids.ts';
import { removeBuilding } from './death.ts';
import { addBuilding } from './entities.ts';
import { TER } from './map/types.ts';
import { bCost, bldOk, can, pay } from './rules.ts';
import type { Building, Spot } from './types.ts';
import type { World } from './world.ts';

export function canPlace(
  world: World,
  type: BuildingId,
  tx: number,
  tz: number,
  rot: 0 | 1,
  pid: number,
  seen = true,
): boolean {
  const d = BUILDINGS[type];
  const w = rot ? d.d : d.w;
  const h = rot ? d.w : d.d;
  const N = world.N;
  const p = world.players[pid];
  if (tx < 1 || tz < 1 || tx + w > N - 1 || tz + h > N - 1) {
    return false;
  }
  let water = 0;
  for (let z = tz; z < tz + h; z++) {
    for (let x = tx; x < tx + w; x++) {
      const i = z * N + x;
      if (seen && !p.exp[i]) {
        return false;
      }
      if (world.occ[i]) {
        const o = world.get(world.occ[i]);
        if (!(
          d.gate &&
          o &&
          o.k === 'b' &&
          o.owner === pid &&
          (o.type === 'wall' || o.type === 'palisade')
        )) {
          return false;
        }
      }
      const t = world.map.ter[i];
      if (t === TER.WATER || t === TER.SHALLOW) {
        water++;
        if (!d.water) {
          return false;
        }
      }
    }
  }
  if (d.water) {
    if (water < w * h * 0.55) {
      return false;
    }
    let land = 0;
    let sea = 0;
    for (let k = -1; k <= w; k++) {
      const rim: Spot[] = [
        [tx + k, tz - 1],
        [tx + k, tz + h],
        [tx - 1, tz + k],
        [tx + w, tz + k],
      ];
      for (const [x, z] of rim) {
        if (world.nav.pass(x, z, 0, p.team)) {
          land++;
        }
        if (world.nav.pass(x, z, 1, p.team) && world.map.ter[z * N + x] === TER.WATER) {
          sea++;
        }
      }
    }
    return land > 0 && sea > 1;
  }
  return true;
}

export function place(
  world: World,
  pid: number,
  type: BuildingId,
  tx: number,
  tz: number,
  rot: 0 | 1 = 0,
): Building | null {
  const p = world.players[pid];
  const c = bCost(p, type);
  if (bldOk(world, p, type) || !can(p, c) || !canPlace(world, type, tx, tz, rot, pid)) {
    return null;
  }
  if (BUILDINGS[type].gate) {
    for (const b of [...world.blds]) {
      if (BUILDINGS[b.type].wall && b.owner === pid) {
        const w = rot ? 1 : 3;
        const h = rot ? 3 : 1;
        if (b.tx >= tx && b.tx < tx + w && b.tz >= tz && b.tz < tz + h) {
          removeBuilding(world, b, true);
        }
      }
    }
  }
  pay(p, c);
  return addBuilding(world, type, pid, tx, tz, false, rot);
}
