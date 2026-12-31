// What a player may do and what it costs. The `…Ok` functions return a reason, or null when nothing stands in the way.
import { BUILDINGS } from './data/buildings.ts';
import { amount, costKeys } from './data/cost.ts';
import type { Age, BuildingId, TechId, UnitId } from './data/ids.ts';
import { AGES } from './data/rules.ts';
import { TECHS } from './data/techs.ts';
import type { Cost, TechDef } from './data/types.ts';
import { UNITS } from './data/units.ts';
import { computeStats } from './stats.ts';
import type { Player } from './types.ts';
import type { World } from './world.ts';

export function can(p: Pick<Player, 'res'>, cost: Cost): boolean {
  return costKeys(cost).every((k) => !(p.res[k] < amount(cost, k)));
}

export function pay(p: Player, cost: Cost, s = 1): void {
  for (const k of costKeys(cost)) {
    p.res[k] -= amount(cost, k) * s;
  }
}

export function bCost(p: Player, type: BuildingId): Cost {
  const c = { ...BUILDINGS[type].cost };
  if (c.w) {
    c.w = Math.round(c.w * p.m.bldWood);
  }
  return c;
}

export function tCost(p: Player, id: TechId): Cost {
  const c = { ...TECHS[id].cost };
  if (!TECHS[id].ageUp) {
    for (const k of costKeys(c)) {
      c[k] = Math.round((amount(c, k) * p.m.techCost) / 5) * 5;
    }
  }
  return c;
}

const needsAge = (age: Age): string => `Needs the ${AGES[age]}`;

export function hasBuilding(world: World, p: Player, type: BuildingId): boolean {
  return world.blds.some((b) => b.owner === p.id && b.type === type && b.done);
}

export function bldOk(world: World, p: Player, type: BuildingId): string | null {
  const d = BUILDINGS[type];
  if (d.age > p.age) {
    return needsAge(d.age);
  }
  if (d.req && !hasBuilding(world, p, d.req)) {
    return 'Needs a ' + BUILDINGS[d.req].name;
  }
  return null;
}

export function unitOk(p: Player, type: UnitId): string | null {
  const d = UNITS[type];
  return d.age > p.age ? needsAge(d.age) : null;
}

export function techOk(world: World, p: Player, id: TechId): string | null {
  const T = TECHS[id];
  if (p.techs.has(id)) {
    return 'Done';
  }
  if (T.faction && T.faction !== p.faction) {
    return 'Other faction';
  }
  if (T.age > p.age) {
    return needsAge(T.age);
  }
  if (T.req && !p.techs.has(T.req)) {
    return 'Needs ' + TECHS[T.req].name;
  }
  if (T.ageUp) {
    if (T.ageUp !== p.age + 1) {
      return 'Done';
    }
    const set = new Set(
      world.blds
        .filter(
          (b) =>
            b.owner === p.id &&
            b.done &&
            BUILDINGS[b.type].age === p.age &&
            !BUILDINGS[b.type].wall &&
            b.type !== 'house' &&
            b.type !== 'farm' &&
            b.type !== 'tc',
        )
        .map((b) => b.type),
    );
    if (p.age === 0 && hasBuilding(world, p, 'house')) {
      set.add('house');
    }
    if (set.size < 2 && !(p.age === 2 && set.has('castle'))) {
      return 'Needs two buildings of the current age';
    }
  }
  return null;
}

export function techsAt(p: Player, bld: BuildingId): TechDef[] {
  return Object.values(TECHS).filter(
    (t) =>
      t.at === bld &&
      !p.techs.has(t.id) &&
      (!t.faction || t.faction === p.faction) &&
      (!t.req || p.techs.has(t.req)) &&
      (!t.ageUp || t.ageUp === p.age + 1),
  );
}

export function researching(world: World, p: Player, id: TechId): boolean {
  return world.blds.some((b) => b.owner === p.id && b.q.some((q) => q.k === 't' && q.id === id));
}

export function applyTech(world: World, p: Player, id: TechId): void {
  p.techs.add(id);
  const T = TECHS[id];
  if (T.ageUp) {
    p.age = T.ageUp;
    for (const b of world.blds) {
      if (b.owner === p.id) {
        b.max = world.S(b).hp;
      }
    }
  }
  computeStats(world, p);
  world.ev.push({ t: T.ageUp ? 'age' : 'tech', p: p.id, id });
}
