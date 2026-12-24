// Herds, prey and wild raptors.
import { fight } from './combat.ts';
import type { UnitStats } from './data/types.ts';
import { UNITS } from './data/units.ts';
import { cos, hypot, sin } from './exact.ts';
import { go, reachable } from './movement.ts';
import { nextOrder } from './orders.ts';
import { forNear } from './space.ts';
import type { Unit } from './types.ts';
import type { World } from './world.ts';

export function updateAnimal(world: World, u: Unit, d: UnitStats): void {
  if (u.run) {
    if (
      world.tick > u.run.t ||
      go(world, u, { x0: u.run.x, z0: u.run.z, x1: u.run.x, z1: u.run.z }, 0.5)
    ) {
      u.run = null;
    }
    return;
  }
  if (u.foe) {
    const t = world.getUnit(u.foe);
    if (!t || t.dead || t.inside || hypot(t.x - u.x, t.z - u.z) > 11 || fight(world, u, d, t) < 0) {
      u.foe = 0;
      u.path = null;
    }
    return;
  }
  if (d.hostile && (world.tick + u.id) % 10 === 0) {
    forNear(world, u.x, u.z, d.los, (v) => {
      if (
        !u.foe &&
        v.owner &&
        UNITS[v.type].domain === 'land' &&
        UNITS[v.type].cat !== 'animal' &&
        !v.hid &&
        reachable(world, u, v)
      ) {
        u.foe = v.id;
      }
    });
  }
  if (u.ord) {
    if (u.ord.t !== 'move' && u.ord.t !== 'garrison') {
      u.ord = null;
      return;
    }
    const { x, z } = u.ord.t === 'move' ? u.ord : u;
    if (go(world, u, { x0: x, z0: z, x1: x, z1: z }, 0.4)) {
      nextOrder(world, u);
    }
    return;
  }
  if (!u.wander && !u.owner && world.R() < 0.004) {
    const a = world.R() * 6.28;
    u.wander = { x: u.x + sin(a) * 1.6, z: u.z + cos(a) * 1.6 };
  }
  if (u.wander) {
    u.vcap = 0.5;
    if (
      go(world, u, { x0: u.wander.x, z0: u.wander.z, x1: u.wander.x, z1: u.wander.z }, 0.3) ||
      world.R() < 0.01
    ) {
      u.wander = null;
      u.vcap = 0;
      u.path = null;
    }
  }
}
