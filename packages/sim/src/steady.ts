// Villagers who work by themselves. The player chooses what matters, and whoever has nothing to do finds work that fits:
// close to a place to bring it to, safe, and with the right number on each thing. An order from the player always goes
// first: `ordered` notes it on those it was given to.
import { DUG, goodOf, KEYS, SHARES } from './ai/gatherers.ts';
import { findPlace } from './ai/town.ts';
import { BUILDINGS } from './data/buildings.ts';
import { amount } from './data/cost.ts';
import type { ResourceKey } from './data/ids.ts';
import { NEXT_AGE } from './data/rules.ts';
import { UNITS } from './data/units.ts';
import { rectOf } from './entities.ts';
import { hypot } from './exact.ts';
import { findRes } from './gathering.ts';
import { reachable } from './movement.ts';
import { give, unpen } from './orders.ts';
import { rectDist } from './path.ts';
import { place } from './placement.ts';
import { bCost, bldOk, can, tCost } from './rules.ts';
import type {
  Building,
  Entity,
  Fighter,
  Focus,
  GatherType,
  HintKind,
  Order,
  Plan,
  Player,
  Point,
  Purse,
  Unit,
} from './types.ts';
import type { World } from './world.ts';

/** Ticks between two looks around. */
const LOOK = 20;
/** Ticks for which someone stays where the player sent or stopped them, before they look for work again. */
const REST = 600;
/** Ticks before someone gets other work again. */
const SETTLED = 600;
/** Ticks for which a place stays dangerous after somebody was struck there, and how far around. */
const DANGER = { for: 1200, near: 9, places: 12 };
/** Tiles around armed enemies where nobody works. */
const FOE = 10;
/** Tiles from a drop-off to the work, from a villager to the work, and to a building site. */
const TRIP = 15;
/** The same for wood, gold and stone when there is none that close. */
const FAR = 30;
const WALK = 34;
const SITE = 26;
/** Tiles around where the player sent someone in which they look for work first, and ticks they then stay with it. */
const HERE = 7;
const KEPT = 3600;
/** With a longer way home than this a camp is worth its wood. */
const LONG = 7;
/** Ticks until the same hint may come again, and until any may. */
const AGAIN = 7200;
const QUIET = 900;
/** The share of villagers on what the player chose. The others gather what else is needed. */
const CHOSEN = 0.65;
/** The wood that farms leave to the player. Nobody lays out farms when something other than food is chosen. */
export const FARM_LEAVES: Partial<Record<Focus, number>> = { balanced: 150, f: 40 };
/** The wood that is left after an empty farm is sown again by someone new. */
const SOWN_LEAVES: Record<Focus, number> = { balanced: 40, f: 0, w: 150, g: 150, s: 150 };
/** Most farms that wait for their builder. */
const FARMS = 3;

export const FOCUSES: readonly Focus[] = ['balanced', 'f', 'w', 'g', 's'];

const worker = (u: Unit): boolean => u.type === 'villager' || u.type === 'fishingShip';

/** What the player told these units goes before what they would do by themselves. */
export function ordered(world: World, pid: number, ids: readonly number[]): void {
  const steady = !!world.players[pid].plan?.focus;
  for (const i of ids) {
    const u = world.getUnit(i);
    if (!u || u.owner !== pid || !worker(u) || !(steady || u.auto || u.stay)) {
      continue;
    }
    const last = u.q.at(-1) ?? u.ord;
    const stands = !last || last.t === 'move' || last.t === 'amove' || last.t === 'patrol';
    u.auto = undefined;
    u.stay = !stands ? undefined : u.ord ? 1 : world.tick + REST;
  }
}

/**
 * The player chose what matters, or wants nobody to work by themselves. Then every villager puts their work down, also
 * those who were sent to it, so that the player can hand it all out anew.
 */
export function setFocus(world: World, p: Player, focus: Focus | null): void {
  p.plan = { ...p.plan, focus: focus ?? undefined };
  for (const u of world.units) {
    if (u.owner !== p.id || !(u.auto || (!focus && u.type === 'villager'))) {
      continue;
    }
    if (focus) {
      u.auto = 1; // they may change at once
      continue;
    }
    u.auto = u.stay = undefined;
    if (u.inside || u.ord?.t === 'garrison') {
      u.prev = null; // first to safety, but not back to work
    } else {
      give(world, u, null);
    }
  }
}

/** Somebody of this player was struck here. */
export function noteDanger(world: World, p: Player, t: Fighter): void {
  const { plan } = p;
  if (!plan?.focus) {
    return;
  }
  const spots = (plan.danger ?? []).filter((d) => world.tick - d.t < DANGER.for);
  const same = spots.find((d) => hypot(d.x - t.x, d.z - t.z) < 4);
  if (same) {
    same.t = world.tick;
  } else {
    spots.push({ x: t.x, z: t.z, t: world.tick });
  }
  plan.danger = spots.slice(-DANGER.places);
}

/** Something the player may want to know. The same thing is not said again for a while. */
export function hint(world: World, p: Player, what: HintKind, k?: ResourceKey): void {
  const plan = (p.plan ??= {});
  const told = (plan.told ??= {});
  const key = what + (k ?? '');
  if (
    world.tick - (told[key] ?? -AGAIN) < AGAIN ||
    world.tick - (told.any ?? -QUIET) < QUIET // one thing at a time
  ) {
    return;
  }
  told[key] = told.any = world.tick;
  world.ev.push({ t: 'hint', p: p.id, what, k });
}

/** Something to gather, and how far it is from where it goes. */
interface Work {
  e: Entity;
  res: GatherType;
  trip: number;
  /** Tiles it counts as further away than it is, because other food is better. */
  extra: number;
}

/** A farm on which nothing grows until it is sown again. */
const isEmpty = (e: Entity | undefined): boolean =>
  e?.k === 'b' && e.type === 'farm' && e.done && e.food <= 0;

/** One look around. What takes long is only worked out when somebody needs it. */
class Look {
  readonly world: World;
  readonly p: Player;
  readonly plan: Plan;
  readonly crew: Unit[] = [];
  readonly boats: Unit[] = [];
  readonly by: Purse = { f: 0, w: 0, g: 0, s: 0 };
  /** Gatherers sent to each thing. */
  readonly sent = new Map<number, number>();
  readonly blds: Building[];
  /** Those whom the player sent to where they are now. */
  readonly led = new Set<Unit>();
  /** The bell has rung, and some are still in shelter. */
  readonly bell: boolean;
  private foes: Fighter[] | null = null;
  private readonly works: Partial<Record<ResourceKey, Work[]>> = {};

  constructor(world: World, p: Player, plan: Plan) {
    this.world = world;
    this.p = p;
    this.plan = plan;
    this.blds = world.blds.filter((b) => b.owner === p.id);
    let bell = false;
    for (const u of world.units) {
      if (u.owner !== p.id || !worker(u) || u.dead) {
        continue;
      }
      if (u.inside || u.ord?.t === 'garrison') {
        bell ||= !!u.prev;
        continue;
      }
      (u.type === 'villager' ? this.crew : this.boats).push(u);
      if (u.ord?.t === 'gather') {
        this.count(u.ord.id, goodOf(u.ord), 1);
      }
    }
    this.bell = bell;
  }

  count(id: number, k: ResourceKey, n: 1 | -1): void {
    this.by[k] += n;
    this.sent.set(id, (this.sent.get(id) ?? 0) + n);
  }

  /** Whether something was passed over because of enemies. */
  unsafe = false;

  safe(at: Point): boolean {
    const ok = this.quiet(at);
    this.unsafe ||= !ok;
    return ok;
  }

  private quiet(at: Point): boolean {
    const { world, p, plan } = this;
    if (
      plan.danger?.some(
        (d) => world.tick - d.t < DANGER.for && hypot(d.x - at.x, d.z - at.z) < DANGER.near,
      )
    ) {
      return false;
    }
    this.foes ??= [
      ...world.units.filter((u) => {
        const d = UNITS[u.type];
        return (
          (u.owner ? world.foe(p.id, u.owner) && d.cat !== 'villager' : d.hostile) &&
          !!d.atk &&
          !u.inside &&
          !u.hid &&
          p.vis[(u.z | 0) * world.N + (u.x | 0)]
        );
      }),
      ...world.blds.filter(
        (b) => BUILDINGS[b.type].arrows && world.foe(p.id, b.owner) && (b.known ?? 0) & (1 << p.id),
      ),
    ];
    return !this.foes.some((f) => hypot(f.x - at.x, f.z - at.z) < FOE);
  }

  /** What there is of this near the player's drop-offs. */
  work(k: ResourceKey): Work[] {
    return (this.works[k] ??= this.search(k));
  }

  /** Whether there is wood to sow one more empty farm. Those who are on their way to one need theirs. */
  sows(leaves: number): boolean {
    const { p } = this;
    const price = amount(bCost(p, 'farm'), 'w');
    const due = this.blds.filter((b) => isEmpty(b) && this.sent.get(b.id)).length;
    return p.res.w >= price * (due + 1) + leaves;
  }

  private search(k: ResourceKey): Work[] {
    const near = this.within(k, TRIP);
    return near.length || k === 'f' ? near : this.within(k, FAR);
  }

  private within(k: ResourceKey, most: number): Work[] {
    const { world, p } = this;
    const drops = this.blds
      .filter((b) => b.done && BUILDINGS[b.type].drop?.includes(k))
      .map((b) => rectOf(b));
    const out: Work[] = [];
    const add = (e: Entity, res: GatherType, extra: number, limit = most) => {
      if (!p.exp[(e.z | 0) * world.N + (e.x | 0)]) {
        return;
      }
      let trip = 1e9;
      for (const r of drops) {
        trip = Math.min(trip, rectDist(e.x, e.z, r));
      }
      if (trip <= limit && this.safe(e)) {
        out.push({ e, res, trip, extra });
      }
    };
    for (const r of world.ress) {
      if (k !== 'f') {
        if (r.type === DUG[k]) {
          add(r, r.type, 0);
        }
      } else if (r.type === 'berry') {
        add(r, 'berry', 0);
      } else if (r.type === 'carcass') {
        add(r, 'carcass', -4); // before it is forgotten
      } else if (r.type === 'fish') {
        add(r, 'fish', 2, 10);
      }
    }
    if (k === 'f') {
      for (const u of world.units) {
        const d = UNITS[u.type];
        if (d.food && !u.dead && !u.inside && (u.owner === p.id || (!u.owner && !d.atk))) {
          add(u, 'carcass', 5, 12);
        }
      }
      for (const b of this.blds) {
        if (b.type === 'farm' && b.done && !b.wk) {
          add(b, 'farm', 3);
        }
      }
    }
    return out;
  }
}

/** How they would like to spread themselves, given what is in stock. The shares add up to 1. */
export function steadyShares(p: Player, focus: Focus, villagers: number): Purse {
  const s: Purse =
    p.age === 0 && villagers > 15 ? { f: 0.58, w: 0.32, g: 0.1, s: 0 } : { ...SHARES[p.age] };
  const next = NEXT_AGE[p.age];
  const price = next ? tCost(p, next) : {};
  for (const k of KEYS) {
    const due = amount(price, k);
    const full = p.res[k] / (260 + p.age * 160 + due);
    s[k] *= full < 1 ? 1.5 - full : Math.max(0.1, 0.5 - (full - 1) * 0.3);
    if (p.plan?.save && p.res[k] < due) {
      s[k] = (s[k] || 0.1) * 1.6;
    }
  }
  const all = KEYS.reduce((sum, k) => sum + (k === focus ? 0 : s[k]), 0) || 1;
  for (const k of KEYS) {
    if (focus === 'balanced') {
      s[k] /= all;
    } else {
      s[k] = k === focus ? CHOSEN : (s[k] / all) * (1 - CHOSEN);
    }
  }
  return s;
}

/** Called on every tick for everyone who plays themselves. */
export function steadyWork(world: World, p: Player): void {
  const { plan } = p;
  if (!plan?.focus || p.ai || (world.tick + p.id * 3) % LOOK) {
    return;
  }
  const l = new Look(world, p, plan);
  if (l.bell) {
    return;
  }
  const free = l.crew.filter((u) => {
    const led = !!u.stay && !u.auto; // those who failed to get somewhere by themselves wait too
    const is = isFree(world, u);
    if (is && led) {
      l.led.add(u);
    }
    return is;
  });
  for (const u of l.boats) {
    if (isFree(world, u)) {
      fishOn(l, u);
    }
  }
  const left = helpBuild(l, free);
  const n = l.crew.length + l.boats.length;
  const share = steadyShares(p, plan.focus, n);
  const lack = (k: ResourceKey) => share[k] * Math.max(n, 6) - l.by[k];
  if (!left.length) {
    moveOne(l, lack);
  }
  // who stands on an empty farm without wood to sow it has nothing to do either
  if (!can(p, bCost(p, 'farm'))) {
    left.push(...l.crew.filter((u) => waits(world, u)));
  }
  for (const v of left.slice(0, 8)) {
    employ(l, v, share, lack);
  }
}

/** Nothing to do, and not told to stay here. */
function isFree(world: World, u: Unit): boolean {
  if (u.ord) {
    return false;
  }
  if (u.stay === 1) {
    u.stay = world.tick + REST; // has just arrived
  } else if (u.auto && world.tick - u.auto < LOOK * 4 && !u.stay) {
    u.stay = world.tick + 200; // could not get to it: no hurry to fail again
  }
  if (u.stay && world.tick < u.stay) {
    return false;
  }
  u.stay = undefined;
  return true;
}

/** On a farm that has given all it had, until there is wood. */
function waits(world: World, u: Unit): boolean {
  const o = u.ord;
  const farm =
    o?.t === 'gather' && o.res === 'farm' && !u.q.length ? world.getBuilding(o.id) : null;
  return !!farm && isEmpty(farm) && farm.wk === u.id && rectDist(u.x, u.z, rectOf(farm)) <= 0;
}

function fishOn(l: Look, u: Unit): void {
  const shoal = findRes(l.world, u, 'fish', u.x, u.z, 24);
  if (shoal && l.safe(shoal)) {
    assign(l.world, u, { t: 'gather', id: shoal.id, res: 'fish' });
    l.count(shoal.id, 'f', 1);
  }
}

/** Gives work, and marks that it did not come from the player. */
function assign(world: World, u: Unit, o: Order): void {
  give(world, u, o);
  u.auto = Math.max(1, world.tick);
}

const landOf = (world: World, u: Unit): number => world.nav.compAt(u.x, u.z, 0);

// ---- building sites
const builds = (o: Order | null, id: number): boolean => o?.t === 'build' && o.id === id;

/** Those who are free help to finish what the player has begun. Returns those who are still free. */
function helpBuild(l: Look, free: readonly Unit[]): Unit[] {
  const { world, crew } = l;
  const left = [...free];
  for (const b of l.blds) {
    if (b.done) {
      continue;
    }
    const near = (u: Unit) =>
      hypot(u.x - b.x, u.z - b.z) < SITE && world.nav.touches(rectOf(b), 0, landOf(world, u));
    const closest = (us: readonly Unit[]) =>
      us
        .filter(near)
        .sort((a, c) => hypot(a.x - b.x, a.z - b.z) - hypot(c.x - b.x, c.z - b.z))
        .at(0);
    let there = crew.filter((u) => builds(u.ord, b.id)).length;
    const wanted = Math.min(6, Math.ceil(BUILDINGS[b.type].time / 40));
    while (there < wanted && left.length && l.safe(b)) {
      const u = closest(left);
      if (!u) {
        break;
      }
      left.splice(left.indexOf(u), 1);
      assign(world, u, { t: 'build', id: b.id });
      there++;
    }
    // nobody will come: somebody leaves the work they found by themselves
    if (
      !there &&
      world.tick - Math.max(b.born, b.wt ?? 0) > 100 &&
      !crew.some((u) => u.q.some((o) => builds(o, b.id))) &&
      crew.filter((u) => u.auto && u.ord?.t === 'build').length < 3 &&
      l.safe(b)
    ) {
      const u = closest(crew.filter((c) => c.auto && c.ord?.t === 'gather' && !c.q.length));
      if (u) {
        leave(l, u);
        assign(world, u, { t: 'build', id: b.id });
      }
    }
  }
  return left;
}

// ---- gathering
/** Forgets the work this one has, in the counts. */
function leave(l: Look, u: Unit): void {
  if (u.ord?.t === 'gather') {
    l.count(u.ord.id, goodOf(u.ord), -1);
  }
}

/** The best work of this kind for this villager: a short way home, not far to go, and not crowded. */
function best(
  l: Look,
  v: Unit,
  k: ResourceKey,
  o: { leaves?: number; around?: number } = {},
): Work | null {
  const { world, plan } = l;
  const land = landOf(world, v);
  const { leaves = SOWN_LEAVES[plan.focus ?? 'balanced'], around = WALK } = o;
  const away = (w: Work) => hypot(w.e.x - v.x, w.e.z - v.z);
  const rate = (w: Work) => 2 * w.trip + 0.6 * away(w) + w.extra + 1.6 * (l.sent.get(w.e.id) ?? 0);
  const sows = k === 'f' && l.sows(leaves);
  let found: Work | null = null;
  let m = 1e9;
  for (const w of l.work(k)) {
    const r = rate(w);
    if (
      r < m &&
      away(w) < around &&
      !(w.res === 'farm' && (l.sent.get(w.e.id) || (isEmpty(w.e) && !sows))) &&
      (w.res === 'fish' ? reachable(world, v, w.e) : world.nav.touches(rectOf(w.e), 0, land))
    ) {
      m = r;
      found = w;
    }
  }
  return found;
}

function employ(l: Look, v: Unit, share: Purse, lack: (k: ResourceKey) => number): void {
  const { world, p } = l;
  if (world.nav.pocket(v.x, v.z, 0)) {
    unpen(world, p.id, [v.id]);
  }
  if (l.led.has(v) && workHere(l, v)) {
    return;
  }
  let hungry = false;
  let busy = false;
  for (const k of [...KEYS].sort(
    (a, b) => Number(share[b] > 0) - Number(share[a] > 0) || lack(b) - lack(a),
  )) {
    const w = best(l, v, k);
    if (w) {
      leave(l, v);
      start(l, v, w, k);
      busy = true;
      break;
    }
    if (k === 'f') {
      const laid = layFarm(l, v);
      if (laid === true) {
        return;
      }
      hungry = laid === null;
    }
  }
  // better the last wood into a farm than nobody at work
  const farm = busy || v.ord ? null : best(l, v, 'f', { leaves: 0 });
  if (farm) {
    start(l, v, farm, 'f');
  }
  // who has farms knows how it goes
  if (hungry && !l.unsafe && (!v.ord || !l.blds.some((b) => b.type === 'farm'))) {
    hint(world, p, 'food');
  }
}

/** The player led them here, so they take what is close, and stay with it for a while. */
function workHere(l: Look, v: Unit): boolean {
  let found: [Work, ResourceKey] | null = null;
  let m = 1e9;
  for (const k of KEYS) {
    const w = best(l, v, k, { around: HERE });
    const D = w && hypot(w.e.x - v.x, w.e.z - v.z);
    if (w && D !== null && D < m) {
      m = D;
      found = [w, k];
    }
  }
  if (!found) {
    return false;
  }
  start(l, v, ...found);
  v.auto = l.world.tick + KEPT;
  return true;
}

function start(l: Look, v: Unit, w: Work, k: ResourceKey): void {
  const { world, p } = l;
  const o: Order = { t: 'gather', id: w.e.id, res: w.res };
  const home = v.carry && v.carry.n >= 1 && v.carry.k !== k ? nearDrop(l, v, v.carry.k) : null;
  if (home) {
    assign(world, v, { t: 'deposit', id: home.id }); // it would be thrown away
    v.q.push(o);
  } else {
    assign(world, v, o);
  }
  l.count(w.e.id, k, 1);
  if (w.trip > LONG && w.res !== 'farm' && l.by[k] >= 3) {
    hint(world, p, 'camp', k);
  }
}

function nearDrop(l: Look, v: Unit, k: ResourceKey): Building | null {
  const land = landOf(l.world, v);
  let found: Building | null = null;
  let m = TRIP;
  for (const b of l.blds) {
    const D = rectDist(v.x, v.z, rectOf(b));
    if (
      D < m &&
      b.done &&
      BUILDINGS[b.type].drop?.includes(k) &&
      l.world.nav.touches(rectOf(b), 0, land)
    ) {
      m = D;
      found = b;
    }
  }
  return found;
}

/** Somebody who found their work by themselves goes where more are needed, or closer to a drop-off. */
function moveOne(l: Look, lack: (k: ResourceKey) => number): void {
  const { world, crew } = l;
  const [most, , , least] = [...KEYS].sort((a, b) => lack(b) - lack(a));
  const over = lack(least);
  const pool = crew.filter(
    (u) =>
      u.auto &&
      (u.auto === 1 || world.tick - u.auto > SETTLED) &&
      u.ord?.t === 'gather' &&
      !u.q.length &&
      (u.carry?.n ?? 0) < 1.5,
  );
  if (lack(most) > 1.2 && over < -1.2) {
    for (const u of pool) {
      if (
        u.ord?.t === 'gather' &&
        goodOf(u.ord) === least &&
        (u.ord.res !== 'farm' || over < -2.5)
      ) {
        const w = best(l, u, most);
        if (w) {
          leave(l, u);
          start(l, u, w, most);
          return;
        }
      }
    }
  }
  // trees go one by one, and the way home grows
  const u = pool.find((q) => q.id % 8 === Math.floor(world.tick / LOOK) % 8);
  if (u?.ord?.t === 'gather' && u.ord.res !== 'farm') {
    const k = goodOf(u.ord);
    const at = world.get(u.ord.id);
    const home = at && nearDropTo(l, at, k);
    if (home !== undefined && home > LONG) {
      const w = best(l, u, k);
      if (w && w.trip < home * 0.6) {
        leave(l, u);
        start(l, u, w, k);
      }
    }
  }
}

function nearDropTo(l: Look, at: Entity, k: ResourceKey): number {
  return l.blds
    .filter((b) => b.done && BUILDINGS[b.type].drop?.includes(k))
    .reduce((m, b) => Math.min(m, rectDist(at.x, at.z, rectOf(b))), 1e9);
}

/**
 * Lays out a farm where there is no other food. False when it is not the time for one, null when the player has
 * to do something first: build a mill, get wood, or choose food.
 */
function layFarm(l: Look, v: Unit): boolean | null {
  const { world, p, plan, blds } = l;
  const leaves = FARM_LEAVES[plan.focus ?? 'balanced'];
  const cost = bCost(p, 'farm');
  if (bldOk(world, p, 'farm') || leaves === undefined || p.res.w < amount(cost, 'w') + leaves) {
    return null;
  }
  if (
    (plan.farm ?? 0) > world.tick ||
    blds.filter((b) => b.type === 'farm' && !b.done).length >= FARMS
  ) {
    return false;
  }
  const land = landOf(world, v);
  const homes = blds
    .filter(
      (b) =>
        b.done &&
        (b.type === 'tc' || b.type === 'mill') &&
        hypot(b.x - v.x, b.z - v.z) < WALK &&
        world.nav.touches(rectOf(b), 0, land),
    )
    .sort((a, b) => (a.type === b.type ? 0 : a.type === 'tc' ? -1 : 1));
  for (const b of homes) {
    const q = l.safe(b) && findPlace(world, p, 'farm', b, b.w / 2 + 1, b.w / 2 + 6, 0, v);
    const farm = q && place(world, p.id, 'farm', q[0], q[1]);
    if (farm) {
      blds.push(farm);
      assign(world, v, { t: 'build', id: farm.id });
      l.by.f++;
      return true;
    }
  }
  plan.farm = world.tick + 400;
  return false;
}
