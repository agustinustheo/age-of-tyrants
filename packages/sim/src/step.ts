// One tick of the battle.
import { think } from './ai/think.ts';
import { updateProjectiles } from './combat.ts';
import { BUILDINGS } from './data/buildings.ts';
import { DIFFICULTY } from './data/rules.ts';
import { UNITS } from './data/units.ts';
import { defeat } from './death.ts';
import { sq } from './exact.ts';
import { updateBuilding } from './production.ts';
import { trainAgain } from './repeat.ts';
import { hasBuilding } from './rules.ts';
import { updateSight } from './sight.ts';
import { forNear, rebuildGrid, separate } from './space.ts';
import { steadyWork } from './steady.ts';
import { DT } from './time.ts';
import type { HoldReason, Player, Unit, WinReason } from './types.ts';
import { updateUnit } from './units.ts';
import type { World } from './world.ts';

const HOLD = 200; // seconds a Wonder or every relic must be held

export function stepWorld(world: World): void {
  world.tick++;
  world.time += DT;
  world.budget = 7000;
  const T = world.tick;
  if (world.nav.dirty && T % 6 === 0) {
    world.nav.regions();
  }
  rebuildGrid(world, true);
  if (T % 10 === 1) {
    const { players } = world;
    const cap = world.cfg.popCap || 200;
    for (let i = 1; i < players.length; i++) {
      players[i].pop = players[i].cap = 0;
    }
    for (const b of world.blds) {
      if (b.owner && b.done) {
        players[b.owner].cap = Math.min(cap, players[b.owner].cap + (world.S(b).pop || 0));
      }
    }
    for (const u of world.units) {
      if (u.owner) {
        players[u.owner].pop += (u._s ?? UNITS[u.type]).pop;
      }
    }
  }
  for (let i = 0; i < world.units.length; i++) {
    const u = world.units[i];
    if (!u.dead) {
      updateUnit(world, u);
    }
  }
  separate(world);
  const { blds, units } = world;
  for (let i = 0; i < blds.length; i++) {
    updateBuilding(world, blds[i]);
  }
  updateProjectiles(world);
  let alive = 0;
  for (let i = 0; i < units.length; i++) {
    if (!units[i].dead) {
      units[alive++] = units[i];
    }
  }
  if (alive < units.length) {
    units.length = alive;
    rebuildGrid(world);
  }
  for (const p of world.players) {
    if (p.id && !p.dead) {
      if ((T + p.id * 2) % 6 === 0) {
        updateSight(world, p);
      }
      if (p.ai && (T + p.id * 7) % Math.round(DIFFICULTY[p.aiLevel ?? 'normal'].think * 20) === 0) {
        think(world, p);
      }
      if (!p.ai) {
        steadyWork(world, p);
        trainAgain(world, p);
      }
    }
  }
  if (T % 20 === 0) {
    everySecond(world);
  }
}

export function everySecond(world: World): void {
  // herds change hands
  for (const u of world.units) {
    if (UNITS[u.type].herd) {
      let best = null as Unit | null;
      let bd = 9.5;
      let own = false;
      forNear(world, u.x, u.z, 3.1, (v) => {
        if (v.owner && UNITS[v.type].cat !== 'animal') {
          if (v.owner === u.owner) {
            own = true;
          }
          const d = sq(v.x - u.x) + sq(v.z - u.z);
          if (d < bd) {
            bd = d;
            best = v;
          }
        }
      });
      if (best && !own && best.owner !== u.owner) {
        u.owner = best.owner;
        u._s = world.players[best.owner].us[u.type];
        if (best.owner) {
          world.ev.push({ t: 'herd', x: u.x, z: u.z, p: best.owner });
        }
      }
    }
  }
  for (const b of world.blds) {
    if (b.relics) {
      world.players[b.owner].res.g += b.relics * 0.75;
    }
  }
  // victory
  if (world.over) {
    return;
  }
  const fallen = lostTowns(world);
  for (const p of fallen) {
    defeat(world, p, 'town');
  }
  const relicsAll =
    world.blds.reduce((s, b) => s + b.relics, 0) +
    world.ress.filter((r) => r.type === 'relic').length +
    world.units.filter((u) => u.relic).length;
  for (const p of world.players) {
    if (p.id && !p.dead) {
      const u = world.units.some((u) => u.owner === p.id && UNITS[u.type].cat !== 'animal');
      const v = world.units.some((u) => u.owner === p.id && u.type === 'villager');
      const key = world.blds.some(
        (b) =>
          b.owner === p.id &&
          !BUILDINGS[b.type].wall &&
          !['house', 'farm', 'tower'].includes(b.type),
      );
      if (
        (!u && !key) ||
        (p.aiLevel &&
          !v &&
          (!hasBuilding(world, p, 'tc') || p.res.f < 50) &&
          world.units.filter((u) => u.owner === p.id).length < 6)
      ) {
        defeat(world, p);
        continue;
      }
      const w = world.blds.some((b) => b.owner === p.id && b.type === 'wonder' && b.done);
      const rel =
        relicsAll > 1 &&
        world.blds.reduce((s, b) => s + (b.owner === p.id ? b.relics : 0), 0) === relicsAll;
      const holds: [boolean, HoldReason][] = [
        [w, 'wonder'],
        [rel, 'relics'],
      ];
      for (const [on, key2] of holds) {
        const k = p.id + key2;
        if (on) {
          if (!(k in world.hold)) {
            world.hold[k] = HOLD;
            world.ev.push({ t: 'hold', p: p.id, why: key2 });
          } else if (--world.hold[k] <= 0) {
            win(world, p.team, key2);
            return;
          }
        } else {
          delete world.hold[k];
        }
      }
    }
  }
  const teams = new Set(world.players.filter((p) => p.id && !p.dead).map((p) => p.team));
  if (teams.size === 1) {
    win(world, [...teams][0], fallen.length ? 'town' : 'conquest');
  }
}

/**
 * Who is beaten because their side has no Town Center and nobody on it may build one yet. When that is true of every side
 * left, nobody is: then they fight to the last.
 */
function lostTowns(world: World): Player[] {
  const left = world.players.filter((p) => p.id && !p.dead);
  const goesOn = new Set(
    left
      .filter(
        (p) =>
          p.age >= BUILDINGS.tc.age || world.blds.some((b) => b.owner === p.id && b.type === 'tc'),
      )
      .map((p) => p.team),
  );
  return goesOn.size ? left.filter((p) => !goesOn.has(p.team)) : [];
}

export function win(world: World, team: number, why: WinReason): void {
  world.over = { team, why, time: world.time };
  world.ev.push({ t: 'over', team, why });
}
