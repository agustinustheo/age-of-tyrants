// Allies fight together. Whoever is about to attack asks the others on its side, and those who are ready make a pact:
// one enemy, one moment, and a place for each from which it strikes. A person is an ally like any other: computers see
// where the person's army fights and join it. All chance comes from world.R, and who has no ally never gets here.
import { BUILDINGS } from '../data/buildings.ts';
import type { DifficultyId } from '../data/ids.ts';
import { UNITS } from '../data/units.ts';
import { atan2, cos, hypot, sin } from '../exact.ts';
import type { AttackKind, AttackPlan, Building, Pact, Player, Point, Unit } from '../types.ts';
import type { World } from '../world.ts';
import { act, CLICK, free, SEND } from './hands.ts';
import type { Turn } from './turn.ts';
import { isMilitary } from './turn.ts';

interface Together {
  /** How likely it asks before an attack, or says yes when asked. */
  asks: number;
  /** How likely it goes along when it sees an ally fight in the town of an enemy. */
  joins: number;
  /** Seconds it waits for an ally who is not ready. */
  waits: number;
  /** Seconds by which it comes too late, at most. */
  late: number;
  /** Seconds it waits for the others in front of the town. */
  holds: number;
  /** It strikes the enemy its side has chosen when it goes alone, too. */
  loyal: boolean;
}
/** Squire hardly thinks of the others. Knight does now and then, and loosely. The better ones nearly always. */
const TOGETHER: Record<DifficultyId, Together> = {
  easy: { asks: 0.1, joins: 0.1, waits: 0, late: 40, holds: 0, loyal: false },
  normal: { asks: 0.5, joins: 0.4, waits: 35, late: 25, holds: 10, loyal: false },
  hard: { asks: 0.85, joins: 0.8, waits: 80, late: 5, holds: 40, loyal: true },
  brutal: { asks: 0.97, joins: 0.95, waits: 90, late: 0, holds: 45, loyal: true },
};
/** What the ones who were asked do while the first one strikes: the same, from another side or beside it, or less. */
type Way = 'sides' | 'beside' | 'raid' | 'feint';
const WAYS: Record<Way, number> = { sides: 5, beside: 1.5, raid: 1, feint: 1.5 };

/** Part of the army it has in mind with which it goes along, and the fewest who are of use. */
const ENOUGH = 0.6;
const FEWEST = 6;
/** With this many soldiers it goes along, however large the army is that it dreams of. */
const PLENTY = 30;
/** Two who strike together need not wait until each has a whole army: this much of one between them will do. */
const BETWEEN = 1.5;
/** So many times the soldiers of the other side, and they go on without a rest until it is over. */
const STRONGER = 1.5;
/** Tiles from the enemy's town at which they gather, and how close to a town their way may lead them. */
const AROUND = 27;
const CLEAR = 17;
/** The angle between two of them, at least. More than a quarter of a circle makes two fronts of one town. */
const APART = 1.7;
/** Seconds for lining up and for what is in the way. */
const DELAY = 12;
/** Speed over the sea, and seconds until the transports are full. */
const SAIL = 1.5;
const BOARDING = 50;
/** Tiles around a town in which soldiers fight for it, and how many make a battle. */
const FIELD = 26;
const BATTLE = 5;
/** Seconds after which it thinks again about a fight of an ally. */
const AGAIN = 90;

const far = (a: Point, b: Point): number => hypot(a.x - b.x, a.z - b.z);
const wayOf = (p: Player): Together => TOGETHER[p.aiLevel ?? 'normal'];

/** The others on this side who still play. */
export const mates = (world: World, p: Player): Player[] =>
  world.players.filter((q) => q.id && q !== p && !q.dead && q.team === p.team);

const enemies = (world: World, p: Player): Player[] =>
  world.players.filter((q) => q.id && !q.dead && q.team !== p.team);

/** The middle of a town. */
const townOf = (world: World, q: number): Building | undefined =>
  world.blds.find((b) => b.owner === q && b.type === 'tc') ??
  world.blds.find((b) => b.owner === q && !BUILDINGS[b.type].wall);

const soldiersOf = (world: World, q: number): Unit[] =>
  world.units.filter((u) => u.owner === q && !u.dead && isMilitary(u));

/** Whether an army of this player fights in the town of an enemy now. Allies see what each other's soldiers do. */
function fightsAt(world: World, q: Player, town: Point): boolean {
  let n = 0;
  for (const u of world.units) {
    if (u.owner === q.id && !u.dead && isMilitary(u) && far(u, town) < FIELD) {
      n++;
    }
  }
  return n >= BATTLE;
}

/**
 * The enemy this side strikes next: one who is near to all of them, has few soldiers left at home, or is in a fight
 * already. Everyone on the side comes to the same answer at the same time.
 */
export function chosenFoe(world: World, p: Player): Player | null {
  const us = [p, ...mates(world, p)].sort((a, b) => a.id - b.id);
  const them = enemies(world, p)
    .map((q) => ({ q, town: townOf(world, q.id) }))
    .filter((e): e is { q: Player; town: Building } => !!e.town);
  if (them.length < 2) {
    return them[0]?.q ?? null;
  }
  const homes = us.flatMap((m) => m.ai?.home ?? townOf(world, m.id) ?? []);
  const N = world.N;
  const rows = them.map(({ q, town }) => {
    const army = soldiersOf(world, q.id);
    // those they see in front of their own towns do not guard the other one
    const away = army.filter(
      (u) => p.vis[(u.z | 0) * N + (u.x | 0)] && homes.some((h) => far(h, u) < FIELD),
    ).length;
    const way = homes.reduce((sum, h) => sum + far(h, town), 0);
    const fought = us.filter((m) => fightsAt(world, m, town));
    const chosen = us.some((m) => m.ai?.attack && m.ai.foe === q.id);
    return { q, way, guards: army.length - away, fought, chosen };
  });
  const guards = rows.reduce((sum, r) => sum + r.guards, 0) / rows.length;
  let best = rows[0];
  let least = Infinity;
  for (const r of rows) {
    const weak = (r.guards + 6) / (guards + 6);
    const score =
      r.way *
      (0.6 + 0.4 * weak) *
      (r.fought.some((m) => !m.ai) ? 0.4 : r.fought.length ? 0.65 : 1) *
      (r.chosen ? 0.7 : 1);
    if (score < least) {
      least = score;
      best = r;
    }
  }
  return best.q;
}

/** Whether it follows the choice of its side now, and does not just take whoever is closest. */
export const isLoyal = (world: World, p: Player): boolean =>
  wayOf(p).loyal && mates(world, p).length > 0;

/** Those in the same pact who still keep to it. */
const partners = (world: World, p: Player, pact: Pact): Pact[] =>
  mates(world, p).flatMap((q) =>
    q.ai?.pact && q.ai.pact.by === pact.by && q.ai.pact.since === pact.since ? [q.ai.pact] : [],
  );

/** The first attack of a battle never comes before its time, and nobody goes with too few or while in trouble. */
function isReady(world: World, q: Player, force: number): boolean {
  const { ai } = q;
  const plan = ai?.plan;
  return (
    !!ai &&
    !!plan &&
    !ai.attack &&
    !ai.pact &&
    !(ai.threat && world.tick - ai.threat.t < 200) &&
    (ai.wave > 0 || world.time > (ai.rest ?? 0)) &&
    (q.age > 0 || q.aiLevel === 'brutal') &&
    force >= Math.max(FEWEST, Math.min(PLENTY, ai.target * plan.size * ENOUGH))
  );
}

/** What it could send: everyone who is at home and can get to the enemy, if need be by ship. */
const atHome = (world: World, q: Player): Unit[] => {
  const helping = new Set(q.ai?.aid?.flatMap((a) => a.ids));
  const all = soldiersOf(world, q.id).filter(
    (u) => !u.inside && !helping.has(u.id) && UNITS[u.type].domain !== 'water',
  );
  if (q.ai?.reach || !world.limits.wide) {
    return all;
  }
  const foot = all.filter((u) => UNITS[u.type].domain === 'land');
  const seats = world.units.filter((u) => u.owner === q.id && u.type === 'transport').length * 12;
  return [...all.filter((u) => UNITS[u.type].domain !== 'land'), ...foot.slice(0, seats)];
};

/** Whether its side has the upper hand and should not let the others recover: far more soldiers, or more players left. */
export function pressesOn(t: Turn): boolean {
  const { world, p, ai } = t;
  const us = mates(world, p);
  if (!ai.wave || !us.length || !wayOf(p).loyal) {
    return false;
  }
  const count = (side: readonly Player[]) =>
    side.reduce(
      (n, q) => n + soldiersOf(world, q.id).filter((u) => UNITS[u.type].domain !== 'water').length,
      0,
    );
  const them = enemies(world, p);
  const more = them.length < us.length + 1 ? 1 : STRONGER;
  return count([p, ...us]) > count(them) * more;
}

/** Whether it and an ally who is ready are enough together, though it would still wait for more if it went alone. */
export function enoughTogether(t: Turn, plan: AttackPlan, force: number, need: number): boolean {
  const { world, p } = t;
  return (
    wayOf(p).loyal &&
    isReady(world, p, force) &&
    plan.ask !== 0 &&
    mates(world, p).some((q) => {
      const n = q.ai && q.ai.plan?.ask !== 0 ? atHome(world, q).length : 0;
      return n + force >= need * BETWEEN && isReady(world, q, n);
    })
  );
}

/** What came of asking the others: a pact, a moment of patience, or it goes alone. */
export function askAllies(
  t: Turn,
  plan: AttackPlan,
  force: readonly Unit[],
): 'pact' | 'wait' | 'no' {
  const { world, p, ai } = t;
  const others = mates(world, p).filter((q) => q.ai);
  const way = wayOf(p);
  if (!others.length || plan.kind === 'raid' || plan.kind === 'air' || plan.kind === 'sea') {
    return 'no';
  }
  // it makes up its mind once for each attack
  plan.ask ??= world.R() < way.asks ? 1 : 0;
  if (!plan.ask) {
    return 'no';
  }
  const ready = others.filter((q) => {
    if (!isReady(world, q, atHome(world, q).length) || !q.ai?.plan) {
      return false;
    }
    q.ai.plan.ask ??= world.R() < wayOf(q).asks ? 1 : 0;
    return q.ai.plan.ask === 1;
  });
  if (!ready.length) {
    plan.asked ??= world.time;
    return world.time - plan.asked < way.waits ? 'wait' : 'no';
  }
  if (!act(t, CLICK)) {
    return 'wait';
  }
  const foe = chosenFoe(world, p);
  const town = foe && townOf(world, foe.id);
  if (!foe || !town) {
    return 'no';
  }
  ai.foe = foe.id;
  makePact(t, town, [{ q: p, us: force }, ...ready.map((q) => ({ q, us: atHome(world, q) }))]);
  return 'pact';
}

interface Party {
  q: Player;
  us: readonly Unit[];
}

/** Gives everyone a place and a moment to set out, so that all of them strike at once. */
function makePact(t: Turn, town: Building, all: Party[]): void {
  const { world, p } = t;
  const way = pick(world, WAYS);
  const spots = placesFor(world, town, all, way === 'beside');
  const trips = all.map((a, i) => tripOf(world, a, spots[i], town));
  const strike = world.time + DELAY + Math.max(...trips.map((x) => x.time));
  all.forEach(({ q }, i) => {
    const { ai } = q;
    if (!ai) {
      return;
    }
    const { spot, time } = trips[i];
    const late = world.R() * wayOf(q).late;
    ai.foe = town.owner;
    ai.pact = {
      by: p.id,
      since: world.tick,
      foe: town.owner,
      go: strike - time + late,
      strike: strike + late,
    };
    // the one who asked always comes with everyone. One of the others may do something else meanwhile
    const kind: AttackKind = i === 1 && spot && (way === 'raid' || way === 'feint') ? way : 'push';
    if (i || kind !== 'push') {
      ai.plan = { kind, size: ai.plan?.size ?? 1 };
    }
    if (spot && kind !== 'raid') {
      Object.assign(ai.pact, { x: spot.x, z: spot.z });
    }
    if (kind !== 'push') {
      // it draws them away first
      ai.pact.go -= 20;
    }
  });
}

function pick<K extends string>(world: World, table: Record<K, number>): K {
  const all = Object.entries(table) as [K, number][];
  let r = world.R() * all.reduce((sum, [, n]) => sum + n, 0);
  for (const [k, n] of all) {
    r -= n;
    if (r <= 0) {
      return k;
    }
  }
  return all[0][0];
}

/** A place in front of the town for each: where it comes from anyway, but well apart from the others. */
function placesFor(world: World, town: Point, all: Party[], beside: boolean): number[] {
  const at = all.map(({ q }) => {
    const home = q.ai?.home ?? town;
    return atan2(home.x - town.x, home.z - town.z);
  });
  const mid = atan2(
    at.reduce((s, a) => s + sin(a), 0),
    at.reduce((s, a) => s + cos(a), 0),
  );
  const off = at.map((a) => atan2(sin(a - mid), cos(a - mid)));
  const order = off.map((_, i) => i).sort((a, b) => off[a] - off[b] || a - b);
  const gap = beside ? 0.3 : APART + world.R() * 0.7;
  const close = order.some((i, k) => k > 0 && off[i] - off[order[k - 1]] < gap);
  const out = [...at];
  if (beside || close) {
    order.forEach((i, k) => (out[i] = mid + (k - (order.length - 1) / 2) * gap));
  }
  return out;
}

interface Trip {
  /** Not there when it cannot walk to the town. */
  spot: Point | null;
  time: number;
}

/** Where on that side of the town it can gather without walking into a town, and how long it takes to get there. */
function tripOf(world: World, { q, us }: Party, angle: number, town: Building): Trip {
  const { nav } = world;
  const home = q.ai?.home ?? us[0];
  const from = nav.nearest(home.x, home.z + 3, 0, 0, -1, 10);
  const land = from ? nav.compAt(from[0], from[1], 0) : 0;
  const slow = Math.min(...us.map((u) => world.S(u).speed));
  const straight = far(home, town) / slow;
  const near = { x0: town.tx, z0: town.tz, x1: town.tx + town.w, z1: town.tz + town.d };
  if (!from || !land || !nav.touches(near, 0, land)) {
    // whoever crosses the sea comes straight, at the speed of a transport
    return { spot: null, time: far(home, town) / SAIL + (world.limits.vast ? BOARDING : 0) };
  }
  const direct = atan2(home.x - town.x, home.z - town.z);
  const turn = atan2(sin(angle - direct), cos(angle - direct));
  const towns = enemies(world, q).flatMap((e) => townOf(world, e.id) ?? []);
  for (const share of [1, 0.6, 0.25]) {
    const a = direct + turn * share;
    const x = town.x + sin(a) * AROUND;
    const z = town.z + cos(a) * AROUND;
    const at =
      x > 3 && z > 3 && x < world.N - 3 && z < world.N - 3 && nav.nearest(x, z, 0, land, -1, 7);
    if (!at) {
      continue;
    }
    const rect = { x0: at[0], z0: at[1], x1: at[0], z1: at[1] };
    const way = nav.find(from[0], from[1], rect, 1, 0, q.team, world.limits.way);
    if (!way || nav.partial) {
      continue;
    }
    let length = 0;
    let last = { x: from[0], z: from[1] };
    let safe = true;
    for (const [px, pz] of way) {
      const next = { x: px, z: pz };
      length += far(last, next);
      safe &&= towns.every((b) => distTo(b, last, next) > CLEAR);
      last = next;
    }
    if (safe) {
      return { spot: { x: at[0], z: at[1] }, time: length / slow };
    }
  }
  return { spot: null, time: straight * 1.15 };
}

/** Tiles from a point to the line between two others. */
function distTo(c: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const L = dx * dx + dz * dz;
  const s = L ? Math.max(0, Math.min(1, ((c.x - a.x) * dx + (c.z - a.z) * dz) / L)) : 0;
  return hypot(c.x - a.x - dx * s, c.z - a.z - dz * s);
}

/** Whether it is time to set out for the pact. Forgets one that came to nothing. */
export function pactCalls(t: Turn): boolean {
  const { world, p, ai } = t;
  const { pact } = ai;
  if (!pact) {
    return false;
  }
  const foe = world.players[pact.foe];
  // it was kept at home too long, the enemy is gone, or nobody else is coming
  if (!foe || foe.dead || world.time > pact.strike + 45 || !partners(world, p, pact).length) {
    delete ai.pact;
    return false;
  }
  ai.foe = pact.foe;
  return world.time >= pact.go;
}

/** In front of the town: whether the others are there too, or it has waited long enough. */
export function allThere(t: Turn, here: boolean): boolean {
  const { world, p, ai } = t;
  const { pact } = ai;
  if (!pact) {
    return true;
  }
  if (here) {
    pact.there = 1;
  }
  const { holds } = wayOf(p);
  const missing = partners(world, p, pact).some((q) => !q.there && q.x !== undefined);
  return here && (!missing || world.time > pact.strike + holds);
}

/** An army of an ally fights in the town of an enemy, and it goes there at once. */
export function joinsFight(t: Turn, force: readonly Unit[]): boolean {
  const { world, p, ai } = t;
  if (ai.pact || !isReady(world, p, force.length)) {
    return false;
  }
  if ((ai.joined !== undefined && world.time - ai.joined < AGAIN) || !free(t, SEND)) {
    return false;
  }
  for (const q of mates(world, p)) {
    for (const e of enemies(world, p)) {
      const town = townOf(world, e.id);
      if (town && fightsAt(world, q, town)) {
        ai.joined = world.time;
        if (world.R() >= wayOf(p).joins) {
          return false;
        }
        ai.foe = e.id;
        return true;
      }
    }
  }
  return false;
}
