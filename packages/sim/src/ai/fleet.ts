// The fleet of a computer player. It looks for the enemy at sea, builds the ships that beat what it has seen, keeps them
// together, guards its boats and docks, hunts those of others, and clears the way before soldiers land. Who is outnumbered
// sails home, and villagers mend the ships there.
import { BUILDINGS } from '../data/buildings.ts';
import { amount, costKeys } from '../data/cost.ts';
import { FACTIONS } from '../data/factions.ts';
import type { UnitId } from '../data/ids.ts';
import type { UnitDef, UnitStats } from '../data/types.ts';
import { UNITS } from '../data/units.ts';
import { hypot } from '../exact.ts';
import { give, moveGroup } from '../orders.ts';
import { unitOk } from '../rules.ts';
import { sees } from '../sight.ts';
import type { Building, Fleet, Point, Spot, Unit } from '../types.ts';
import type { World } from '../world.ts';
import { mates } from './allies.ts';
import { act, due, SEND } from './hands.ts';
import { landings } from './invasion.ts';
import { raidFromWater } from './raiders.ts';
import { helpers } from './rescue.ts';
import type { Turn } from './turn.ts';
import { isMilitary } from './turn.ts';

/** Ships it wants in each age where the sea is all there is, and where one can also walk. */
const WANTED = { sea: [0, 5, 9, 12], river: [0, 3, 5, 7] } as const;
const MOST = 16;
/** How many more a faction has that is made for the sea, as a part of that. */
const FOND = 0.4;
/** Fewest who sail out together, and the share of what it wants that is enough. */
const PACK = 3;
const READY = 0.7;
/** Tiles around something of its own, and around an enemy, that belong to one fight. */
const NEAR = 15;
const FIGHT = 13;
/** How much stronger it has to be to seek a fight, to stay in one, and to stay in one at its own dock. */
const SEEK = 1;
const STAY = 0.45;
const STAND = 0.3;
/** Seconds it remembers where an enemy fleet was, and of what ships it was made. */
const FRESH = 50;
const STALE = 240;
/** Seconds between two hunts, and that one goes on without a fight. */
const PAUSE = 25;
const HUNT = 130;
/** Share of its hit points below which a ship goes home, and above which it comes back. */
const HURT = 0.45;
const SOUND = 0.93;
const MENDERS = 2;
/** Seconds after which nobody waits for a ship to be mended. */
const MENDING = 70;
/** A ship on its way to a place this close to the new one goes on. */
const SAME = 6;

/** The kinds it builds for a fight at sea. */
const WARSHIPS = ['galley', 'fireShip', 'tideRider'] as const satisfies readonly UnitId[];
/** What it expects as long as it has seen nobody. */
const USUAL: Partial<Record<UnitId, number>> = { galley: 3, fireShip: 1, tideRider: 1 };

const isShip = (u: Unit): boolean => UNITS[u.type].domain === 'water';
const isWarship = (u: Unit): boolean => isShip(u) && isMilitary(u);
/** Swimmers and flyers fight ships as well. */
const isSeaFoe = (u: Unit): boolean => isMilitary(u) && UNITS[u.type].domain !== 'land';
const off = (a: Point, b: Point): number => hypot(a.x - b.x, a.z - b.z);

/** Battles from before keep the habits they had. */
export const hasFleet = (t: Turn): boolean => t.world.limits.fish && t.naval;

/** Its warships, but not those who help an ally. */
export function manageFleet(t: Turn): void {
  if (hasFleet(t)) {
    const away = helpers(t.ai);
    commandFleet(
      t,
      t.units.filter((u) => isWarship(u) && !away.has(u.id)),
    );
  }
}

function commandFleet(t: Turn, ships: readonly Unit[]): void {
  const { world, p, ai } = t;
  const docks = t.done.filter((b) => b.type === 'dock');
  const [dock] = docks;
  if (!dock) {
    return;
  }
  // with no ship left it still sees who comes, and builds against them
  const first = ships[0] ?? t.fishers[0] ?? world.nav.nearest(dock.x, dock.z, 1, 0, p.team, 9);
  if (!first) {
    return;
  }
  const plan = (ai.fleet ??= { step: 'rest', x: dock.x, z: dock.z, t: world.time });
  const [fx, fz] = Array.isArray(first) ? first : [first.x, first.z];
  const sea = world.nav.compAt(fx, fz, 1);
  const port = harbour(world, dock, sea, p.team);
  if (!port) {
    return;
  }
  const foes = world.units.filter(
    (u) => u.owner && world.foe(p.id, u.owner) && isSeaFoe(u) && !u.inside && sees(world, p.id, u),
  );
  remember(t, plan, foes, sea);
  if (!due(t, 2)) {
    return;
  }
  mend(t, plan, ships, dock, port);
  hideFishers(t, foes, port);
  const here = ships.filter((u) => u.id !== plan.scout && !inDock(world, plan, u));
  if (!here.length) {
    scoutSea(t, plan, ships, sea);
    return;
  }
  const lead = middle(here);
  const around = (at: Point, r: number) => foes.filter((u) => off(u, at) < r);

  // in the middle of a fight it either stays or goes, all together
  const close = around(lead, FIGHT);
  if (close.length) {
    t.hands.urgent = true;
    const odds = chances(world, here, close);
    if (odds < (off(lead, port) < NEAR ? STAND : STAY)) {
      set(plan, 'home', port, world.time);
      sail(t, here, port, 'move');
      return;
    }
  }
  if (plan.step === 'home') {
    if (here.some((u) => off(u, port) > NEAR) && world.time - plan.t < HUNT / 2) {
      sail(t, here, port, 'move');
      return;
    }
    set(plan, 'rest', port, world.time);
  }

  const raid = trouble(t, docks, foes);
  if (raid) {
    t.hands.urgent = true;
    if (off(raid, port) < NEAR || chances(world, here, around(raid, FIGHT)) > STAY) {
      set(plan, 'guard', raid, world.time);
      sail(t, here, raid, 'amove');
    } else {
      sail(t, here, port, 'move');
    }
    return;
  }

  // it clears the way for its own soldiers, and for those of an ally it attacks with
  const [landing] = [
    ...landings(world, ai.ferries),
    ...(ai.pact ? mates(world, p).flatMap((q) => landings(world, q.ai?.ferries)) : []),
  ];
  if (landing) {
    const at = world.nav.nearest(landing.x, landing.z, 1, sea);
    if (at) {
      set(plan, 'escort', { x: at[0], z: at[1] }, world.time);
      sail(t, here, plan, 'amove');
      return;
    }
  }

  scoutSea(t, plan, ships, sea);
  if (plan.step === 'hunt') {
    hunt(t, plan, here, lead, sea, port);
    return;
  }
  const enough = Math.max(PACK, Math.min(wanted(t), limit(t)) * READY);
  const quiet = plan.step === 'rest' && world.time - plan.t > PAUSE;
  const goal = quiet && here.length >= enough ? nextGoal(t, plan, here, lead, sea) : null;
  if (goal) {
    set(plan, 'hunt', goal, world.time);
    sail(t, here, goal, 'amove');
    return;
  }
  if (plan.step !== 'rest') {
    set(plan, 'rest', port, world.time);
  }
  // it waits between the dock and those who fish
  const nets = t.fishers.filter((u) => off(u, dock) < 45);
  const m = nets.length ? middle(nets) : port;
  const at = world.nav.nearest((m.x + port.x) / 2, (m.z + port.z) / 2, 1, sea);
  const calm = here.filter((u) => !u.ord);
  const raiders = raidFromWater(t, sea, port, 25);
  if (raiders && due(t, 6)) {
    sail(t, calm, raiders, 'amove');
  } else if (at && due(t, 6)) {
    sail(
      t,
      calm.filter((u) => hypot(u.x - at[0], u.z - at[1]) > 9),
      { x: at[0], z: at[1] },
      'amove',
    );
  }
}

function set(plan: Fleet, step: Fleet['step'], at: Point, time: number): void {
  if (plan.step !== step || off(plan, at) > SAME) {
    plan.t = time;
  }
  plan.step = step;
  plan.x = at.x;
  plan.z = at.z;
}

/** Sends them as one group. Whoever is on the way there already, or in a fight, is left alone. */
function sail(t: Turn, us: readonly Unit[], at: Point, kind: 'move' | 'amove'): void {
  const near = SAME + us.length / 3;
  const late = us.filter((u) => {
    const o = u.ord;
    if (!o) {
      return off(u, at) > near;
    }
    if (o.t === 'attack' || (o.t === 'amove' && u.tgt && kind === 'amove')) {
      return kind === 'move';
    }
    return o.t !== kind || off(o, at) > near;
  });
  // one or two who fell behind are not worth a hand every time
  const few = kind === 'amove' && late.length * 4 < us.length;
  if (late.length && (!few || due(t, 8)) && act(t, SEND)) {
    moveGroup(t.world, late, at.x, at.z, kind, late.length > 5 ? 'box' : 'line');
  }
}

const middle = (us: readonly Point[]): Point => ({
  x: us.reduce((n, u) => n + u.x, 0) / us.length,
  z: us.reduce((n, u) => n + u.z, 0) / us.length,
});

/** Open water in front of the dock. */
function harbour(world: World, dock: Building, sea: number, team: number): Point | null {
  let best: Spot | null = null;
  let most = -1;
  for (const [a, b] of [
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1],
    [1, 1],
    [-1, 1],
    [1, -1],
    [-1, -1],
  ]) {
    let room = 0;
    for (let k = 2; k <= 7; k++) {
      const [x, z] = [Math.floor(dock.x + a * k), Math.floor(dock.z + b * k)];
      room += world.nav.pass(x, z, 1, team) && world.nav.compAt(x, z, 1) === sea ? 1 : 0;
    }
    if (room > most) {
      most = room;
      best = [dock.x + a * 5, dock.z + b * 5];
    }
  }
  const at = best && world.nav.nearest(best[0], best[1], 1, sea, team, 12);
  return at && { x: at[0], z: at[1] };
}

// ---- who would win

/** Damage a second of one kind of fighter to another, as things stand. */
function harm(a: UnitDef, b: UnitDef & Partial<UnitStats>): number {
  if (!a.atk || (b.domain === 'air' && !a.aa)) {
    return 0;
  }
  const bonus = [b.cat, ...b.tags].reduce((n, k) => n + (a.bonus[k] ?? 0), 0);
  const hit = Math.max(
    1,
    Math.max(0, a.atk - (a.pierce ? (b.pAr ?? b.ar[1]) : (b.mAr ?? b.ar[0]))) + bonus,
  );
  // shooting from afar, many get to shoot at once
  return (hit / a.rate) * (1 + Math.min(6, a.range) * 0.06);
}

/** Above 1 when these are likely to beat those. */
function chances(world: World, us: readonly Unit[], them: readonly Unit[]): number {
  if (!them.length) {
    return 9;
  }
  const force = (a: readonly Unit[], b: readonly Unit[]) => {
    let hits = 0;
    let life = 0;
    for (const u of a) {
      life += u.hp;
      hits += b.reduce((n, v) => n + harm(world.S(u), world.S(v)), 0) / b.length;
    }
    return hits * life;
  };
  return Math.sqrt(force(us, them) / Math.max(1, force(them, us)));
}

// ---- what it knows

/** Notes the largest enemy fleet in sight, and what it is made of. */
function remember(t: Turn, plan: Fleet, foes: readonly Unit[], sea: number): void {
  const { world } = t;
  const fleet = foes.filter(
    (u) => world.nav.compAt(u.x, u.z, 1) === sea && (isShip(u) || off(u, plan) < 40),
  );
  const warships = fleet.filter(isShip);
  if (warships.length) {
    const [lead] = warships;
    const group = warships.filter((u) => off(u, lead) < FIGHT);
    plan.seen = { ...middle(group), n: group.length, t: world.time };
  }
  const known = Object.values(plan.foes ?? {}).reduce((n, k) => n + k, 0);
  if (fleet.length && (fleet.length >= known * 0.6 || world.time - (plan.met ?? 0) > STALE)) {
    const foes: Partial<Record<UnitId, number>> = {};
    for (const u of fleet) {
      foes[u.type] = (foes[u.type] ?? 0) + 1;
    }
    plan.foes = foes;
    plan.met = world.time;
  }
}

/** An enemy at one of its boats, docks or landings. */
function trouble(t: Turn, docks: readonly Building[], foes: readonly Unit[]): Point | null {
  const own: Point[] = [
    ...docks,
    ...t.units.filter((u) => u.type === 'fishingShip' || u.type === 'transport'),
  ];
  let best: Point | null = null;
  let m = NEAR;
  for (const u of foes) {
    if (UNITS[u.type].domain === 'air') {
      continue;
    }
    for (const b of own) {
      const d = off(u, b);
      if (d < m) {
        m = d;
        best = u;
      }
    }
  }
  return best && { x: best.x, z: best.z };
}

// ---- out at sea

/** One ship looks at the sea nobody has seen, until every enemy who has a dock is found. */
function scoutSea(t: Turn, plan: Fleet, ships: readonly Unit[], sea: number): void {
  const { world, p } = t;
  const lost = world.players.some(
    (q) =>
      q.id && !q.dead && world.foe(p.id, q.id) && !knownDocks(t, sea).some((b) => b.owner === q.id),
  );
  const u = ships.find((s) => s.id === plan.scout);
  if (!lost || world.time > world.limits.scouting * 1.5) {
    delete plan.scout;
    return;
  }
  if (!u) {
    delete plan.scout;
    // the fleet is not much smaller without it
    if (ships.length > 1) {
      const fast = [...ships].sort((a, b) => world.S(b).speed - world.S(a).speed)[0];
      plan.scout = fast.id;
    }
    return;
  }
  if (u.ord) {
    return;
  }
  const N = world.N;
  let best: Spot | null = null;
  let m = 1e9;
  for (let i = 0; i < 40; i++) {
    const x = 2 + world.R() * (N - 4);
    const z = 2 + world.R() * (N - 4);
    if (p.exp[(z | 0) * N + (x | 0)] || world.nav.compAt(x, z, 1) !== sea) {
      continue;
    }
    const d = hypot(x - u.x, z - u.z);
    if (d < m) {
      m = d;
      best = [x, z];
    }
  }
  if (best && act(t, SEND)) {
    moveGroup(world, [u], best[0], best[1], 'move');
  }
}

/** Docks of enemies that it has found on this sea. */
const knownDocks = (t: Turn, sea: number): Building[] => {
  const { world, p } = t;
  return world.blds.filter(
    (b) =>
      b.type === 'dock' &&
      world.foe(p.id, b.owner) &&
      p.exp[(b.z | 0) * world.N + (b.x | 0)] &&
      world.nav.touches({ x0: b.tx, z0: b.tz, x1: b.tx + b.w, z1: b.tz + b.d }, 1, sea),
  );
};

/** Where to go: an enemy fleet it can beat, boats that fish, a dock, and the fishing grounds in between. */
function nextGoal(
  t: Turn,
  plan: Fleet,
  here: readonly Unit[],
  lead: Point,
  sea: number,
): Point | null {
  const { world, p } = t;
  const strong = !plan.foes || strength(t, here, plan) >= SEEK;
  if (plan.seen && world.time - plan.seen.t < FRESH && strong) {
    return { x: plan.seen.x, z: plan.seen.z };
  }
  const boats = world.units.filter(
    (u) =>
      u.owner &&
      world.foe(p.id, u.owner) &&
      isShip(u) &&
      !isWarship(u) &&
      sees(world, p.id, u) &&
      world.nav.compAt(u.x, u.z, 1) === sea,
  );
  const guns = here.some((u) => u.type === 'cannonGalleon') || here.length >= 6;
  const docks = strong ? knownDocks(t, sea).filter((b) => guns || !isGuarded(world, b)) : [];
  const goals: Point[] = [...boats, ...docks];
  if (!goals.length) {
    // out at sea there is always someone who fishes
    const banks = world.ress.filter(
      (r) => r.type === 'fish' && off(r, t.home) > 30 && world.nav.compAt(r.x, r.z, 1) === sea,
    );
    return banks.length ? banks[Math.floor(world.R() * banks.length)] : null;
  }
  goals.sort((a, b) => off(a, lead) - off(b, lead));
  return { x: goals[0].x, z: goals[0].z };
}

/** Its chances against the enemy fleet it remembers. */
function strength(t: Turn, here: readonly Unit[], plan: Fleet): number {
  const { world } = t;
  let hits = 0;
  let life = 0;
  let theirHits = 0;
  let theirLife = 0;
  for (const [type, n = 0] of Object.entries(plan.foes ?? {}) as [UnitId, number | undefined][]) {
    const d = UNITS[type];
    theirLife += d.hp * n;
    for (const u of here) {
      hits += (harm(world.S(u), d) * n) / 10;
      theirHits += (harm(d, world.S(u)) * n) / here.length;
    }
  }
  const total = Object.values(plan.foes ?? {}).reduce((n, k) => n + k, 0) || 1;
  hits *= 10 / total;
  life = here.reduce((n, u) => n + u.hp, 0);
  return Math.sqrt((hits * life) / Math.max(1, theirHits * theirLife));
}

/** A castle or a tower shoots at whoever comes near. */
const isGuarded = (world: World, b: Building): boolean =>
  world.blds.some(
    (g) => g.owner === b.owner && g.done && BUILDINGS[g.type].arrows && off(g, b) < 12,
  );

function hunt(t: Turn, plan: Fleet, here: Unit[], lead: Point, sea: number, port: Point): void {
  const { world } = t;
  if (here.length < PACK - 1) {
    set(plan, 'home', port, world.time);
    sail(t, here, port, 'move');
    return;
  }
  const busy = here.some((u) => u.tgt || u.ord?.t === 'attack');
  const there = off(lead, plan) < 8;
  if (busy) {
    plan.t = Math.max(plan.t, world.time - HUNT / 2);
  }
  // a fleet in sight goes before everything else
  const met = plan.seen && world.time - plan.seen.t < 4 && off(plan.seen, plan) > SAME;
  if ((there && !busy) || met || world.time - plan.t > HUNT) {
    const over = world.time - plan.t > HUNT;
    const goal = over ? null : nextGoal(t, plan, here, lead, sea);
    if (!goal || off(goal, lead) < 3) {
      set(plan, 'home', port, world.time);
      sail(t, here, port, 'move');
      return;
    }
    plan.x = goal.x;
    plan.z = goal.z;
  }
  // those in front wait for the others
  const slow = here.filter((u) => off(u, lead) > 14 + here.length / 2);
  if (slow.length && !busy && slow.length < here.length) {
    sail(t, here, lead, 'amove');
    return;
  }
  sail(t, here, plan, 'amove');
}

// ---- home

/** Whether a ship is away to be mended. */
const inDock = (world: World, plan: Fleet, u: Unit): boolean =>
  !!plan.mend?.some((m) => m.id === u.id && world.time - m.t < MENDING);

/** Boats that fish leave when a warship comes. They go back to work by themselves. */
function hideFishers(t: Turn, foes: readonly Unit[], port: Point): void {
  const scared = t.fishers.filter(
    (u) =>
      u.ord?.t !== 'move' &&
      off(u, port) > SAME &&
      foes.some((f) => UNITS[f.type].domain !== 'air' && off(f, u) < 9),
  );
  if (scared.length && act(t, SEND)) {
    moveGroup(t.world, scared, port.x, port.z, 'move');
  }
}

/** Water beside the dock that villagers can reach from the shore. */
function quayOf(world: World, dock: Building, port: Point): Spot {
  const { nav } = world;
  const sea = nav.compAt(port.x, port.z, 1);
  let best: Spot = [port.x, port.z];
  let m = 1e9;
  for (let z = Math.floor(dock.z) - 7; z <= dock.z + 7; z++) {
    for (let x = Math.floor(dock.x) - 7; x <= dock.x + 7; x++) {
      const d = hypot(x + 0.5 - dock.x, z + 0.5 - dock.z);
      const shore = [-1, 1].some((k) => nav.compAt(x + k, z, 0) || nav.compAt(x, z + k, 0));
      if (d < m && shore && nav.compAt(x, z, 1) === sea) {
        m = d;
        best = [x + 0.5, z + 0.5];
      }
    }
  }
  return best;
}

/** Ships that are badly hurt go to the dock, and villagers who live near it mend them there. */
function mend(t: Turn, plan: Fleet, ships: readonly Unit[], dock: Building, port: Point): void {
  const { world, p } = t;
  const list = (plan.mend ?? []).filter((m) => {
    const u = world.getUnit(m.id);
    return u && !u.dead && u.owner === p.id && u.hp < u.max * SOUND && world.time - m.t < STALE;
  });
  for (const u of ships) {
    if (u.hp < u.max * HURT && !list.some((m) => m.id === u.id)) {
      list.push({ id: u.id, t: world.time });
    }
  }
  if (!list.length) {
    delete plan.mend;
    return;
  }
  plan.mend = list;
  const quay = quayOf(world, dock, port);
  const now = list.filter((m) => world.time - m.t < MENDING);
  const late = now
    .map((m) => world.getUnit(m.id))
    .filter((u) => u !== undefined)
    .filter((u) => hypot(u.x - quay[0], u.z - quay[1]) > 5 && u.ord?.t !== 'move');
  if (late.length && act(t, SEND)) {
    moveGroup(world, late, quay[0], quay[1], 'move');
  }
  const hurt = now
    .map((m) => world.getUnit(m.id))
    .find((u) => u && hypot(u.x - quay[0], u.z - quay[1]) < 6);
  if (!hurt || t.threat) {
    return;
  }
  const ids = new Set(list.map((m) => m.id));
  const busy = t.villagers.filter((v) => v.ord?.t === 'repair' && ids.has(v.ord.id)).length;
  const crew = t.villagers
    .filter((v) => (!v.ord || v.ord.t === 'gather') && off(v, dock) < 30)
    .sort((a, b) => off(a, dock) - off(b, dock))
    .slice(0, Math.max(0, MENDERS - busy));
  if (crew.length && act(t, SEND)) {
    crew.forEach((v) => give(world, v, { t: 'repair', id: hurt.id }));
  }
}

// ---- what the docks build

const limit = (t: Turn): number => (t.D.bands ? 4 : MOST);

/** Ships it wants now: more when the enemy has more. */
export function wanted(t: Turn): number {
  const { p, ai } = t;
  const few = WANTED[t.world.map.kind === 'isles' ? 'sea' : 'river'][p.age] ?? 0;
  // who is at home on the water has more of them than others
  const base = Math.round(few * (1 + ((FACTIONS[p.faction].ai.ship ?? 1) - 1) * FOND));
  const theirs = Object.values(ai.fleet?.foes ?? {}).reduce((n, k) => n + k, 0);
  return Math.min(limit(t), Math.max(base, p.age ? theirs + 2 : 0));
}

/** The ships that are worth most against those it has seen, each with how much it wants one. */
export function shipWishes(t: Turn): [UnitId, number][] {
  const { p, ai } = t;
  const have = t.units.filter(isWarship);
  const out: [UnitId, number][] = [];
  if (have.length < wanted(t)) {
    const foes = Object.entries(ai.fleet?.foes ?? USUAL) as [UnitId, number][];
    const all = foes.reduce((n, [, k]) => n + k, 0) || 1;
    for (const type of WARSHIPS) {
      if (unitOk(p, type)) {
        continue;
      }
      const d = p.us[type];
      const price = costKeys(d.cost).reduce((n, k) => n + amount(d.cost, k), 0);
      let deals = 0;
      let takes = 0;
      for (const [foe, n] of foes) {
        deals += (harm(d, UNITS[foe]) * n) / all;
        takes += (harm(UNITS[foe], d) * n) / all;
      }
      const worth = (deals * d.hp) / Math.max(0.5, takes) / price / price;
      out.push([type, worth * 200]);
    }
    // the best most of all, but not only that one: the enemy learns too
    const best = Math.max(...out.map(([, w]) => w), 1e-9);
    for (const w of out) {
      const share = w[1] / best;
      w[1] = 0.4 + 5 * share * share;
    }
  }
  const guns = have.filter((u) => u.type === 'cannonGalleon').length;
  if (t.noLand && have.length > 4 && guns < 4) {
    out.push(['cannonGalleon', isMaster(t, have) ? 6 : 1.5]);
  }
  return out;
}

/** Whether its fleet is far stronger than any it knows of. */
const isMaster = (t: Turn, have: readonly Unit[]): boolean =>
  !t.ai.fleet?.foes || strength(t, have, t.ai.fleet) > 1.5;

/** Whether soldiers can cross: no enemy fleet was seen lately that its own could not beat. */
export function seaIsClear(t: Turn, at: Point): boolean {
  const { world, ai } = t;
  const plan = ai.fleet;
  if (!plan?.seen || world.time - plan.seen.t > FRESH) {
    return true;
  }
  const ships = t.units.filter(isWarship);
  return ships.length > 0 && strength(t, ships, plan) > SEEK && off(plan, at) < 25;
}
