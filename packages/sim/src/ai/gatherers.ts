// Who gathers what.
import { BUILDINGS } from '../data/buildings.ts';
import { amount } from '../data/cost.ts';
import type { Age, ResourceKey } from '../data/ids.ts';
import { rectOf } from '../entities.ts';
import { hypot } from '../exact.ts';
import { findRes } from '../gathering.ts';
import { give } from '../orders.ts';
import { rectDist } from '../path.ts';
import { bCost, can } from '../rules.ts';
import type { Building, Entity, GatherOrder, GatherType, Purse, Unit } from '../types.ts';
import { act, due, free, SEND } from './hands.ts';
import { startBuilding } from './town.ts';
import type { Turn } from './turn.ts';
import { count } from './turn.ts';

export const KEYS: readonly ResourceKey[] = ['f', 'w', 'g', 's'];
/** The share of villagers on each resource, by age. */
export const SHARES: Record<Age, Purse> = {
  0: { f: 0.66, w: 0.34, g: 0, s: 0 },
  1: { f: 0.54, w: 0.32, g: 0.14, s: 0 },
  2: { f: 0.48, w: 0.24, g: 0.2, s: 0.08 },
  3: { f: 0.46, w: 0.2, g: 0.28, s: 0.06 },
};
export const DUG = { w: 'tree', g: 'gold', s: 'stone' } as const;
const CAMP_DROP = { lumber: 'w', mining: 'g', mill: 'f' } as const;

export const goodOf = (o: GatherOrder): ResourceKey =>
  o.res === 'tree' ? 'w' : o.res === 'gold' ? 'g' : o.res === 'stone' ? 's' : 'f';

/** How it would like to spread its villagers now, given what is in stock. */
function wantedShares(t: Turn): Purse {
  const { p, reserved } = t;
  const s =
    p.age === 0 && t.villagers.length > 15
      ? { ...SHARES[0], g: 0.1, f: 0.58, w: 0.32 }
      : { ...SHARES[p.age] };
  for (const k of KEYS) {
    const plenty = 260 + p.age * 160;
    const hi = (t.D.keen ? plenty * 0.6 : plenty) + amount(reserved, k);
    if (p.res[k] > hi) {
      s[k] *= p.res[k] > hi * 2.2 ? 0.15 : 0.5;
    } else if (p.res[k] < (t.D.keen ? 110 : 70)) {
      s[k] *= 1.25;
    }
    if (t.saving && amount(reserved, k) > p.res[k]) {
      s[k] = (s[k] || 0.1) * 1.6;
    }
  }
  if (count(t, 'castle')) {
    s.s *= p.res.s > 400 ? 0.2 : 0.8;
  }
  return s;
}

export function employVillagers(t: Turn): void {
  const V = t.villagers;
  const by: Purse = { f: 0, w: 0, g: 0, s: 0 };
  const idle: Unit[] = [];
  for (const v of V) {
    if (!v.ord) {
      idle.push(v);
    } else if (v.ord.t === 'gather') {
      by[goodOf(v.ord)]++;
    }
  }
  const share = wantedShares(t);
  const all = KEYS.reduce((sum, k) => sum + share[k], 0);
  const lack = (k: ResourceKey) => (share[k] / all) * Math.max(V.length, 6) - by[k];
  /** The one who is called away from other work. */
  let moved = false;
  if (!idle.length && due(t, 3)) {
    // move one from where there are too many
    const ks = [...KEYS].sort((a, b) => lack(a) - lack(b));
    if (lack(ks[3]) > 2 && lack(ks[0]) < -1.5) {
      const v = V.find(
        (v) => v.ord?.t === 'gather' && !v.carry && goodOf(v.ord) === ks[0] && v.ord.res !== 'farm',
      );
      if (v) {
        by[ks[0]]--;
        idle.push(v);
        moved = true;
      }
    }
  }
  for (const v of idle.slice(0, 8)) {
    if (v.ord && !moved) {
      continue; // it went along with the one before
    }
    if (!free(t, SEND)) {
      return;
    }
    // every field takes an order of its own, so a crowd goes to cut and dig, and only a few of them to the fields
    const waiting = idle.filter((u) => !u.ord).length;
    const crowd = !moved && waiting >= CROWD;
    const first = (k: ResourceKey) => (crowd && k !== 'f' ? 100 : 0) + lack(k);
    for (const k of [...KEYS].sort((a, b) => first(b) - first(a))) {
      if (share[k] > 0 && (k === 'f' ? findFood(t, v) : findOther(t, v, k))) {
        const n = crowd && k !== 'f' ? Math.max(lack(k), waiting * 0.7) : lack(k);
        by[k] += 1 + sendAlong(t, v, idle, Math.floor(n));
        break;
      }
    }
  }
}

/** With so many idle it is time to send most of them together. */
const CROWD = 5;
/** Where there is no room for many. */
const FEW: readonly GatherType[] = ['berry', 'fish', 'carcass'];
/** Tiles between idle villagers who are chosen together. */
const TOGETHER = 7;

/** A person draws a box around everyone who stands idle there. Up to `n` others get the order that v got. */
function sendAlong(t: Turn, v: Unit, idle: readonly Unit[], n: number): number {
  const { world } = t;
  const o = v.ord;
  const site = o?.t === 'build' ? world.getBuilding(o.id) : undefined;
  // a field feeds one
  if (!o || !(o.t === 'gather' ? o.res !== 'farm' : site && site.type !== 'farm')) {
    return 0;
  }
  const land = world.nav.compAt(v.x, v.z, 0);
  const others = idle
    .filter(
      (u) =>
        u !== v &&
        !u.ord &&
        hypot(u.x - v.x, u.z - v.z) < TOGETHER &&
        world.nav.compAt(u.x, u.z, 0) === land,
    )
    .slice(0, Math.max(0, o.t === 'gather' && FEW.includes(o.res) ? Math.min(n, 2) : n));
  for (const u of others) {
    give(world, u, { ...o });
  }
  return others.length;
}

/** Settlers who go to the same deposit together. */
const PARTY = 5;

/** On another island they dig and cut what is there. */
export function employSettlers(t: Turn): void {
  const { world, p } = t;
  const want = (['g', 'w', 's'] as const).toSorted((a, b) => p.res[a] - p.res[b]);
  for (const v of t.abroad) {
    if (v.ord) {
      continue;
    }
    if (!free(t, SEND)) {
      return;
    }
    for (const k of want) {
      const r = findRes(world, v, DUG[k], v.x, v.z, 40);
      if (r) {
        if (!startCamp(t, v, k === 'w' ? 'lumber' : 'mining', r)) {
          send(t, v, r, DUG[k]);
        }
        sendAlong(t, v, t.abroad, PARTY);
        break;
      }
    }
  }
}

export function employFishers(t: Turn): void {
  for (const u of t.units) {
    if (u.type === 'fishingShip' && !u.ord) {
      const f = findRes(t.world, u, 'fish', u.x, u.z, 40);
      if (f && act(t, SEND)) {
        u.ord = { t: 'gather', id: f.id, res: 'fish' };
      }
    }
  }
}

function send(t: Turn, v: Unit, to: Entity, res: GatherType): boolean {
  if (!act(t, SEND)) {
    return false;
  }
  give(t.world, v, { t: 'gather', id: to.id, res });
  return true;
}

/** Builds a camp beside r when the way home is long. */
function startCamp(t: Turn, v: Unit, type: keyof typeof CAMP_DROP, r: Entity): Building | null {
  const drop = CAMP_DROP[type];
  let m = 1e9;
  for (const b of t.blds) {
    if (BUILDINGS[b.type].drop?.includes(drop) && b.type !== 'dock') {
      m = Math.min(m, rectDist(r.x, r.z, rectOf(b)));
    }
  }
  if (m > 4.5 && !t.blds.some((b) => b.type === type && !b.done) && t.villagers.length > 7) {
    return startBuilding(t, type, r, 1, 5, [v]);
  }
  return null;
}

const gathers = (u: Unit, res: GatherType): boolean => u.ord?.t === 'gather' && u.ord.res === res;

/** Tiles from home to which villagers go for fish, from a mill or dock to its shoals, and most who fish. */
const FISHING = { home: 21, site: 8, most: 6 };
/** Tiles around enemies where nobody fishes. */
const UNSAFE = 13;

/** Sends a villager to a shoal near home, or to build a mill beside one. */
function goFishing(t: Turn, v: Unit): boolean | 'save' {
  const { world, p, home } = t;
  if (t.villagers.filter((u) => gathers(u, 'fish')).length >= FISHING.most) {
    return false;
  }
  const first = findRes(world, v, 'fish', home.x, home.z, FISHING.home);
  if (!first) {
    return false;
  }
  const safe = (at: Entity) =>
    !(t.threat && hypot(t.threat.x - at.x, t.threat.z - at.z) < UNSAFE) &&
    !world.blds.some(
      (b) => b.owner !== p.id && world.foe(p.id, b.owner) && hypot(b.x - at.x, b.z - at.z) < UNSAFE,
    );
  let shoal: Entity | null = null;
  let m = 1e9;
  for (const b of t.blds) {
    if (
      BUILDINGS[b.type].drop?.includes('f') &&
      hypot(b.x - home.x, b.z - home.z) < FISHING.home + 3
    ) {
      const near = findRes(world, v, 'fish', b.x, b.z, FISHING.site);
      const D = near && rectDist(near.x, near.z, rectOf(b));
      if (near && D !== null && D < m && safe(near)) {
        m = D;
        shoal = near;
      }
    }
  }
  if (shoal) {
    return send(t, v, shoal, 'fish');
  }
  if (!safe(first) || t.villagers.length <= 7 || t.building.some((b) => b.type === 'mill')) {
    return false;
  }
  if (!can(p, bCost(p, 'mill'))) {
    return 'save';
  }
  return !!startBuilding(t, 'mill', first, 1, 5, [v]);
}

function findFood(t: Turn, v: Unit): boolean {
  const { world, p, home, villagers: V, blds: B } = t;
  const berries = findRes(world, v, 'berry', home.x, home.z, 17);
  if (berries && world.units.filter((u) => u.owner === p.id && gathers(u, 'berry')).length < 6) {
    return !!startCamp(t, v, 'mill', berries) || send(t, v, berries, 'berry');
  }
  const carcass = findRes(world, v, 'carcass', home.x, home.z, 16);
  if (carcass) {
    return send(t, v, carcass, 'carcass');
  }
  if (V.length > 8 && V.filter((u) => gathers(u, 'carcass')).length >= 2) {
    const prey = world.units.find(
      (u) =>
        u.type === 'pachy' &&
        hypot(u.x - home.x, u.z - home.z) < 17 &&
        p.exp[(u.z | 0) * world.N + (u.x | 0)] &&
        (!world.limits.fish || world.nav.compAt(u.x, u.z, 0) === world.nav.compAt(v.x, v.z, 0)),
    );
    if (prey) {
      return send(t, v, prey, 'carcass');
    }
  }
  const farm = findRes(world, v, 'farm', home.x, home.z, 26);
  if (farm) {
    return send(t, v, farm, 'farm');
  }
  const fishing = world.limits.fish && goFishing(t, v);
  if (fishing) {
    return fishing !== 'save'; // farms wait until there is wood for the mill
  }
  if (!B.some((b) => b.type === 'mill') && can(p, bCost(p, 'mill'))) {
    return !!startBuilding(t, 'mill', home, 5, 13, [v]);
  }
  // the herds and berries of an island do not last, so its fields go further out
  const far = world.limits.wide && t.noLand ? 16 : 9;
  return (
    !!startBuilding(t, 'farm', home, 3, far, [v]) ||
    B.filter((b) => b.type === 'mill' && b.done).some((b) => startBuilding(t, 'farm', b, 2, 7, [v]))
  );
}

/** Wood, gold or stone. */
function findOther(t: Turn, v: Unit, k: keyof typeof DUG): boolean {
  const { world, home, villagers: V } = t;
  const type = DUG[k];
  let r =
    findRes(world, v, type, home.x, home.z, 26) ||
    findRes(world, v, type, v.x, v.z, 40) ||
    findRes(world, v, type, home.x, home.z, world.limits.fetch);
  if (!r) {
    return false;
  }
  if (k === 'w') {
    const camps = t.blds.filter((b) => b.type === 'lumber' && b.done);
    for (const l of camps) {
      const tree = findRes(world, v, 'tree', l.x, l.z, 6);
      if (tree) {
        r = tree;
        break;
      }
    }
    if (V.filter((u) => gathers(u, 'tree')).length > camps.length * 9) {
      const x = home.x + (world.R() - 0.5) * 20;
      const z = home.z + (world.R() - 0.5) * 20;
      r = findRes(world, v, 'tree', x, z, 16) ?? r;
    }
  }
  if (V.length > 8 && startCamp(t, v, k === 'w' ? 'lumber' : 'mining', r)) {
    return true;
  }
  return send(t, v, r, type);
}
