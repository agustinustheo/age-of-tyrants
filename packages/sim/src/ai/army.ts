// Training an army, scouting, defending and attacking.
import { BUILDINGS } from '../data/buildings.ts';
import { amount, costKeys } from '../data/cost.ts';
import { FACTIONS } from '../data/factions.ts';
import type { BuildingId, FormationId, UnitId } from '../data/ids.ts';
import { UNITS } from '../data/units.ts';
import { rectOf } from '../entities.ts';
import { hypot } from '../exact.ts';
import { reachable } from '../movement.ts';
import { moveGroup } from '../orders.ts';
import { train } from '../production.ts';
import { unitOk } from '../rules.ts';
import { sees } from '../sight.ts';
import type { Building, Mind, AttackPlan, Player, Point, Spot, Unit } from '../types.ts';
import type { World } from '../world.ts';
import {
  allThere,
  askAllies,
  chosenFoe,
  enoughTogether,
  isLoyal,
  joinsFight,
  pactCalls,
  pressesOn,
} from './allies.ts';
import { favourite, leaves, SURE } from './favour.ts';
import { hasFleet, shipWishes } from './fleet.ts';
import {
  callOff,
  FOOT,
  FULL,
  STAY,
  invades,
  leastForce,
  strikers,
  strikesNow,
  surelyWins,
} from './invasion.ts';
import { act, click, due, SEND } from './hands.ts';
import { wantsShips } from './overseas.ts';
import { campOf, partyOf, planNext, strikeBack, wayRound } from './plans.ts';
import { goalAtSea, guardShore, lastOf, raidersOf } from './raiders.ts';
import { helpers } from './rescue.ts';
import type { Turn } from './turn.ts';
import { afford, count, idsOf, isMilitary } from './turn.ts';

const WAVE_FORMATIONS: readonly FormationId[] = ['line', 'box', 'stagger', 'flank'];

/** Tiles that a neighbour seems further away than the one before them. */
const NEXT = 4;

/** Largest army a computer player waits for before it sets out across the sea. */
const FLOCK = 34;
/** Seconds after which it no longer waits for a full army. */
const PATIENCE = 140;
/** Seconds between two attacks of allies who have not agreed on one. */
const APART = 40;
/** Fewest who follow an attack together. Those with slower hands send them in larger groups. */
const TOGETHER = { keen: 5, slow: 8 };
/** With this many soldiers for each one of the enemy it goes on until the end. */
const WON = 2;
/** Siege weapons it wants for that. */
const RAMS = 4;
/** Soldiers and seconds from which on it thinks of the end. */
const ENOUGH = 16;
const LATE = 1500;
/** Tiles around a fight in which soldiers take part in it. */
const FIGHT = 13;
/** Tiles between two armies who fight for the same town. */
const FRONTS = 34;

/** Trains soldiers, and boats. */
export function raiseArmy(t: Turn): void {
  if (t.ai.ferries?.length || t.abroad.length) {
    // the price of a camp on the next island
    t.reserved = { ...t.reserved, w: amount(t.reserved, 'w') + 120 };
  }
  if (t.p.pop < t.p.cap && !t.saving) {
    trainArmy(
      t,
      t.units.filter((u) => isMilitary(u) && !u.inside),
    );
  }
}

export function commandArmy(t: Turn): void {
  const { world, p, ai, D, home } = t;
  const military = t.units.filter((u) => isMilitary(u) && !u.inside);
  const away = helpers(ai);
  const here = military.filter((u) => !away.has(u.id));
  const ships = here.filter((u) => UNITS[u.type].domain === 'water');
  // where it has a fleet, that fights a war of its own
  const fleet = hasFleet(t) ? [] : ships;
  const army = here.filter((u) => UNITS[u.type].domain !== 'water');
  scout(t, army);
  const overseas = world.limits.wide && t.noLand;
  const raid = raidersOf(t);
  const force = army.filter(
    (u) =>
      (u.id !== ai.scout || world.time > world.limits.scouting) &&
      // who cannot cross the water guards the town, or waits for a ship
      (!overseas || !!raid.land || crosses(u)),
  );
  const invasion = overseas && invades(t);
  /** With no room for more it goes with those it has. */
  const eager = overseas && p.pop >= (world.cfg.popCap || 200) - 12 ? (invasion ? FULL : 0.3) : 1;
  if (raid.land) {
    ai.raider = t.threat?.p ?? 0;
    defend(t, force, fleet, raid.land);
    callOff(t);
    return;
  }
  if (!ai.attack) {
    guardShore(t, [...army, ...fleet], raid.sea);
  }
  if (ai.raider !== undefined) {
    if (!ai.attack && !ai.pact) {
      strikeBack(t, force, ai.raider);
    }
    delete ai.raider;
  }
  if (ai.attack) {
    carryOnAttack(t, force, fleet);
    return;
  }
  const plan = (ai.plan ??= planNext(t, force, fleet));
  const agreed = pactCalls(t);
  if (agreed || joinsFight(t, force)) {
    // across the sea the transports are called first
    if (!invasion || strikesNow(t)) {
      const { kind, size } = ai.plan;
      ai.plan = { kind: agreed ? kind : 'push', size };
      startAttack(t, ai.plan, force, fleet, true);
      endMuster(ai, force);
    }
    return;
  }
  const size = Math.max(ai.target * plan.size, invasion ? leastForce(t) : 0);
  const need = Math.min(size, D.most || (overseas ? FLOCK : 70)) * eager;
  const ready = invasion ? strikers(t, force, army) : force.length;
  /** It has waited long enough for more. */
  const tired =
    (!overseas || invasion) &&
    world.time > (ai.rest ?? 0) + (D.bands || invasion ? 2 : 1) * PATIENCE;
  // together they have the upper hand: no games now, and no rest
  const press = !overseas && !ai.pact && force.length >= ENOUGH && pressesOn(t);
  if (press && plan.kind !== 'big' && plan.kind !== 'counter') {
    plan.kind = 'push';
  }
  /** Late in a battle it does not wait when the enemy has hardly anyone left. */
  const now =
    press ||
    (!D.bands &&
      world.time > LATE &&
      force.length >= ENOUGH &&
      outnumbers(world, ai, force, WON) &&
      plan.kind !== 'raid');
  // once the transports are called, the others go as well
  const called = invasion && ai.muster !== undefined;
  const able =
    now ||
    called ||
    goesAlone(plan) ||
    ready >= need * (tired ? 0.6 : 1) ||
    (overseas && ai.wave > 0 && (invasion ? surelyWins(t, force) : outnumbers(world, ai, force)));
  if (
    !ai.pact &&
    (able || (!overseas && enoughTogether(t, plan, force.length, need))) &&
    (now || called || world.time > (ai.rest || D.calm || 0)) &&
    (p.age > 0 || p.aiLevel === 'brutal')
  ) {
    // a town that is empty now will not be so for long
    const alone = called || (askAllies(t, plan, force) === 'no' && able);
    const free = called || plan.kind === 'counter' || !justAfterAlly(world, p);
    if (alone && free && (!invasion || strikesNow(t))) {
      startAttack(t, plan, force, fleet);
      endMuster(ai, force);
    }
  } else if (due(t, 10)) {
    // stragglers come home
    const far = force.filter((u) => !u.ord && hypot(u.x - home.x, u.z - home.z) > 14);
    if (far.length && act(t, SEND)) {
      const x = home.x + 5 * Math.sign(world.N / 2 - home.x);
      const z = home.z + 5 * Math.sign(world.N / 2 - home.z);
      moveGroup(world, far, x, z, 'move');
    }
  }
}

/** The transports were called for this attack. When nobody else can go, they go alone. */
function endMuster(ai: Mind, force: readonly Unit[]): void {
  if (ai.attack || !force.length) {
    delete ai.muster;
  }
  if (!force.length) {
    delete ai.pact;
  }
}

/** Whether the enemy has too few left to stop these. */
function outnumbers(world: World, ai: Mind, force: readonly Unit[], times = 1): boolean {
  const guards = world.units.filter(
    (u) => u.owner === ai.foe && isMilitary(u) && UNITS[u.type].domain !== 'water',
  );
  return force.length >= 8 && force.length > guards.length * times;
}

/** Gets to an island without a ship. */
const crosses = (u: Unit): boolean => UNITS[u.type].domain !== 'land';

function scout(t: Turn, army: readonly Unit[]): void {
  const { world, p, ai, home } = t;
  const u =
    t.units.find((u) => u.id === ai.scout) ||
    army.find((u) => UNITS[u.type].domain === 'air') ||
    army.find((u) => u.type === 'flanker');
  const flies = !!u && UNITS[u.type].domain === 'air';
  // whoever lives on an island keeps looking for others from the sky
  if (
    !u ||
    (world.time >= world.limits.scouting && !(t.naval && t.noLand && flies && world.limits.wide))
  ) {
    return;
  }
  ai.scout = u.id;
  if (u.ord) {
    return;
  }
  const N = world.N;
  let best: Spot | null = null;
  let bs = 1e9;
  for (let i = 0; i < 24; i++) {
    const x = 2 + world.R() * (N - 4);
    const z = 2 + world.R() * (N - 4);
    if (p.exp[(z | 0) * N + (x | 0)]) {
      continue;
    }
    const s = hypot(x - home.x, z - home.z) + hypot(x - u.x, z - u.z) * 0.5;
    if (s < bs) {
      bs = s;
      best = [x, z];
    }
  }
  if (best && act(t, SEND)) {
    moveGroup(world, [u], best[0], best[1], 'move');
  }
}

/** Tiles from a fight at which soldiers join it by themselves. */
const NEAR = 9;

function defend(t: Turn, force: readonly Unit[], fleet: readonly Unit[], threat: Point): void {
  const { home } = t;
  const off = (at: Point) => hypot(at.x - threat.x, at.z - threat.z);
  // those who are there or on their way need no new order
  const g = [...force, ...fleet].filter((u) =>
    !u.ord
      ? off(u) > NEAR
      : u.ord.t === 'move' ||
        (u.ord.t === 'amove' &&
          hypot(u.x - home.x, u.z - home.z) < 35 &&
          off(u.ord) > NEAR + force.length / 8),
  );
  if (g.length && act(t, SEND)) {
    moveGroup(t.world, g, threat.x, threat.z, 'amove');
  }
}

/** Whoever is trained later waits for the next attack. Across the sea nobody flies after the others alone. */
const inBands = (t: Turn): boolean => !!t.D.bands || (t.world.limits.wide && t.noLand);

/** A few of them go, and the army stays home. */
const goesAlone = (plan: AttackPlan): boolean =>
  plan.kind === 'raid' || plan.kind === 'air' || plan.kind === 'sea';

/** Allies who have not agreed on an attack do not set out in the same moment. */
const justAfterAlly = (world: World, p: Player): boolean =>
  world.players.some(
    (q) =>
      q !== p &&
      q.team === p.team &&
      q.ai?.began !== undefined &&
      world.time - q.ai.began < APART + ((p.id * 7) % 20),
  );

/** Most of the `n` who set out have come to a place. */
const areThere = (us: readonly Unit[], at: Point, n: number): boolean =>
  us.filter((u) => hypot(u.x - at.x, u.z - at.z) < 9 + n / 8).length >=
  Math.min(us.length, n) * 0.6;

function carryOnAttack(t: Turn, force: Unit[], fleet: Unit[]): void {
  const { world, p, ai, D, home } = t;
  const plan: AttackPlan = ai.plan ?? { kind: 'push', size: 1 };
  const { step, until = Infinity } = plan;
  if (step === 'feint') {
    if (world.time > until) {
      sendArmy(t, plan, force);
    }
    return;
  }
  const ids = ai.band;
  const band = ids ? [...force, ...fleet].filter((u) => ids.includes(u.id)) : force;
  // the big one is meant to end it: whoever is trained meanwhile counts, and nobody turns back for a lost fight
  const allIn = plan.kind === 'big';
  const won = !D.bands && plan.kind !== 'raid' && outnumbers(world, ai, band, WON);
  const strong =
    (won && band.length > 0) ||
    ((allIn && !inBands(t) ? force : band).length >
      (ai.start ?? 0) * (allIn && t.noLand ? 0 : invades(t) ? STAY : inBands(t) ? 0.45 : 0.3) &&
      (allIn || !D.keen || t.noLand || !isLosing(t, band)));
  const raid = plan.kind === 'raid';
  const at =
    raid && plan.x !== undefined
      ? campAt(world, ai, plan)
      : plan.kind === 'sea'
        ? goalAtSea(t, band)
        : foeSpot(world, p, ai, band);
  if (!strong || !at || (raid && world.time > until)) {
    if (!act(t, SEND)) {
      return;
    }
    ai.attack = 0;
    ai.last = plan.kind;
    delete ai.plan;
    delete ai.pact;
    moveGroup(world, band, home.x + 4, home.z + 5, 'move');
  } else if (step === 'round') {
    const { x = at.x, z = at.z } = plan;
    const here = world.time > until || areThere(band, { x, z }, ai.start ?? 0);
    if (allThere(t, here) && here && act(t, SEND)) {
      delete plan.step;
      moveGroup(world, band, at.x, at.z, 'amove', WAVE_FORMATIONS[ai.wave % 4]);
    }
  } else if (due(t, won ? 3 : 6)) {
    if (ids && !inBands(t) && !goesAlone(plan)) {
      // who was trained meanwhile follows, but not one by one
      const more = force.filter((u) => !ids.includes(u.id) && !u.ord);
      if (more.length >= TOGETHER[D.keen ? 'keen' : 'slow'] && act(t, SEND)) {
        ids.push(...idsOf(more));
        ai.start = (ai.start ?? 0) + more.length;
        moveGroup(world, more, at.x, at.z, 'amove');
      }
    }
    const g = band.filter((u) => !u.ord || u.ord.t === 'move');
    if (g.length && act(t, SEND)) {
      moveGroup(world, g, at.x, at.z, 'amove', 'line');
    }
    const f = goesAlone(plan) ? [] : fleet.filter((u) => !u.ord);
    const afloat = f.length ? goalAtSea(t, f) : null;
    if (afloat && act(t, SEND)) {
      moveGroup(world, f, afloat.x, afloat.z, 'amove');
    }
  }
}

/** What soldiers are worth in a fight, by what they cost and how healthy they are. */
const worth = (us: readonly Unit[]): number =>
  us.reduce((sum, u) => {
    const { cost } = UNITS[u.type];
    return sum + costKeys(cost).reduce((n, k) => n + amount(cost, k), 0) * (u.hp / u.max);
  }, 0);

/** Around the middle of the band it sees far more enemies than friends. */
function isLosing(t: Turn, band: readonly Unit[]): boolean {
  const { world, p } = t;
  const [first] = band.filter((u) => u.ord?.t === 'attack' || u.tgt);
  if (!first) {
    return false;
  }
  const within = (tiles: number) => (u: Unit) => hypot(u.x - first.x, u.z - first.z) < tiles;
  // allies who fight beside it count too. When they strike from the other side, it is one battle for the whole town
  const allies = world.units.filter(
    (u) =>
      u.owner !== p.id &&
      u.owner &&
      !world.foe(u.owner, p.id) &&
      isMilitary(u) &&
      within(FRONTS)(u),
  );
  const near = within(allies.length ? FRONTS : FIGHT);
  const foes = world.units.filter(
    (u) => u.owner && world.foe(u.owner, p.id) && isMilitary(u) && near(u) && sees(world, p.id, u),
  );
  return worth(foes) > worth([...band.filter(near), ...allies]) * 1.6;
}

/** The camp a raid goes to, while it stands. */
const campAt = (world: World, ai: Mind, { x, z }: AttackPlan): Building | null =>
  world.blds.find((b) => b.owner === ai.foe && b.x === x && b.z === z) ?? null;

function startAttack(
  t: Turn,
  plan: AttackPlan,
  force: Unit[],
  fleet: Unit[],
  keepsFoe = false,
): void {
  const { world, p, ai } = t;
  pickFoe(world, p, ai, plan.kind === 'counter' || keepsFoe ? ai.foe : 0);
  if (!goesAlone(plan) && plan.kind !== 'feint') {
    if (sendArmy(t, plan, force)) {
      ai.wave++;
    }
    return;
  }
  const party = partyOf(t, plan.kind, force, fleet);
  const camp = plan.kind === 'sea' ? null : campOf(t);
  const at =
    camp ??
    (!party || plan.kind === 'raid'
      ? null
      : plan.kind === 'sea'
        ? goalAtSea(t, party)
        : foeSpot(world, p, ai, party));
  if (!party || !at) {
    plan.kind = 'push'; // it has not got what that takes
    return;
  }
  if (!act(t, SEND)) {
    return;
  }
  if (plan.kind === 'raid' && camp) {
    const way = hypot(party[0].x - camp.x, party[0].z - camp.z) / world.S(party[0]).speed;
    Object.assign(plan, { x: camp.x, z: camp.z, until: world.time + way * 1.4 + 45 });
  } else if (plan.kind === 'feint') {
    Object.assign(plan, { step: 'feint', until: world.time + 15 + world.R() * 20 });
  }
  ai.wave++;
  setOut(t, party);
  ai.band = idsOf(party);
  moveGroup(world, party, at.x, at.z, 'amove');
}

function setOut(t: Turn, band: readonly Unit[]): void {
  t.ai.attack = 1;
  t.ai.began = t.world.time;
  t.ai.start = band.length;
}

/** Everyone goes, or as many as its level lets go together. The ships follow when it looks again. */
function sendArmy(t: Turn, plan: AttackPlan, force: Unit[]): boolean {
  const { world, p, ai, D } = t;
  const band = D.bands
    ? force.slice(0, Math.ceil(Math.min(ai.target * plan.size, D.most ?? 70)))
    : force;
  const at = foeSpot(world, p, ai, band);
  if (!at || !act(t, SEND)) {
    return false;
  }
  const drawn = plan.kind === 'feint' ? ai.band : undefined;
  setOut(t, band);
  ai.band = idsOf(band);
  if (plan.kind !== 'counter') {
    ai.target = Math.min(D.most || 70, ai.target * (D.grow || 1.14) + 2);
  }
  const { pact } = ai;
  const meet = pact?.x !== undefined && pact.z !== undefined ? { x: pact.x, z: pact.z } : null;
  const round = pact ? meet : wayRound(t, band);
  delete plan.step;
  if (round) {
    const way = hypot(round.x - band[0].x, round.z - band[0].z) / 0.7;
    const until = pact ? pact.strike + 45 : world.time + 30 + way;
    Object.assign(plan, { ...round, step: 'round', until });
  }
  moveGroup(
    world,
    drawn ? band.filter((u) => !drawn.includes(u.id)) : band,
    (round ?? at).x,
    (round ?? at).z,
    'amove',
    WAVE_FORMATIONS[ai.wave % 4],
  );
  return true;
}

/** Picks an enemy, and finds out whether it can walk there. An attack goes on against the same one. */
export function pickFoe(
  world: World,
  p: Player,
  ai: Mind,
  keep = ai.attack ? ai.foe : (ai.pact?.foe ?? 0),
): void {
  const stays = world.blds.some((b) => b.owner === keep);
  let foe = !stays && isLoyal(world, p) ? chosenFoe(world, p) : null;
  let m = foe ? -1 : 1e9;
  for (const q of world.players) {
    if (q.id && !q.dead && q.team !== p.team && m >= 0) {
      const first = q.id === keep && stays;
      const at =
        world.blds.find((b) => b.owner === q.id && b.type === 'tc') ||
        world.blds.find((b) => b.owner === q.id) ||
        // who lost every building but still has villagers is hunted down
        (world.limits.wide ? world.units.find((u) => u.owner === q.id && !u.inside) : undefined);
      if (!at) {
        continue;
      }
      // the closest, but it does not run to where others already fight. Neighbours on vast land live about as far away:
      // there everyone looks to the next one around
      const n = world.players.length - 1;
      const turn = world.limits.vast ? ((q.id - p.id + n) % n) * NEXT : 0;
      const D =
        (hypot(at.x - ai.home.x, at.z - ai.home.z) + turn) * (1 + 0.6 * attackers(world, p, q)) -
        (first ? 1e6 : 0);
      if (D < m) {
        m = D;
        foe = q;
      }
    }
  }
  ai.foe = foe ? foe.id : 0;
  if (foe) {
    const at = world.blds.find((x) => x.owner === ai.foe && !BUILDINGS[x.type].wall);
    const tc = world.blds.find((x) => x.owner === p.id && x.type === 'tc');
    if (at && tc) {
      const q = world.nav.nearest(tc.x, tc.z + 3, 0, 0, -1, 9);
      ai.reach = q ? world.nav.touches(rectOf(at), 0, world.nav.compAt(q[0], q[1], 0)) : true;
    }
  }
}

/** How many computer players of other sides attack q now. */
const attackers = (world: World, p: Player, q: Player): number =>
  world.players.filter((o) => o.ai?.attack && o.ai.foe === q.id && o.team !== p.team && !o.dead)
    .length;

/** Where to strike: the building closest to the attackers, a town center first. */
function foeSpot(world: World, p: Player, ai: Mind, force: readonly Unit[]): Point | null {
  if (!force.length) {
    return null;
  }
  let cx = 0;
  let cz = 0;
  for (const u of force) {
    cx += u.x;
    cz += u.z;
  }
  cx /= force.length;
  cz /= force.length;
  let best: Building | null = null;
  let m = 1e9;
  for (const b of world.blds) {
    if (b.owner === ai.foe && !BUILDINGS[b.type].wall && b.type !== 'farm') {
      const D = hypot(b.x - cx, b.z - cz) - (b.type === 'tc' ? 8 : 0);
      if (D < m) {
        m = D;
        best = b;
      }
    }
  }
  if (!best) {
    pickFoe(world, p, ai);
    return lastOf(world, ai.foe, force);
  }
  return best;
}

type Wish = [type: UnitId, weight: number];

function trainArmy(t: Turn, military: readonly Unit[]): void {
  const { world, p, ai, noLand } = t;
  const taste = FACTIONS[p.faction].ai;
  const foes = world.units.filter((u) => u.owner === ai.foe && isMilitary(u));
  const mounted =
    foes.filter((u) => UNITS[u.type].tags.includes('mounted')).length / (foes.length + 1);
  const flying = foes.filter((u) => UNITS[u.type].cat === 'air').length / (foes.length + 1);
  const n = (type: UnitId) => military.filter((u) => u.type === type).length;
  const limit = t.D.troops ? t.D.troops * (1 + p.age) : 90;
  if ((p.age === 0 && t.villagers.length < 14) || military.length > limit) {
    return;
  }
  const ships = wantsShips(t);
  const full = p.pop >= (world.cfg.popCap || 200) - 8;
  const minHome = noLand ? (invades(t) ? FOOT[p.age] : 6) : 0;
  // who has beaten the enemy's army needs siege weapons to end the battle, and buys nothing else until it has a few
  const rams = n('breacher') + n('spinethrower') + n('powderback');
  const ending =
    !!ai.attack &&
    !t.D.bands &&
    rams < RAMS &&
    count(t, 'siege') > 0 &&
    military.length >= ENOUGH &&
    outnumbers(world, ai, military, WON);
  const wishesAt = (type: BuildingId): Wish[] => {
    switch (type) {
      case 'barracks':
        return noLand && n('spearman') + n('militia') > minHome
          ? []
          : [
              ['spearman', 1 + mounted * 6],
              ['militia', taste.infantry],
            ];
      case 'range':
        return noLand && n('archer') + n('skirmisher') > minHome + 2
          ? []
          : [
              ['archer', 2 + taste.archer],
              ['skirmisher', 1 + flying * 8],
              ['duneRunner', taste.archer],
            ];
      case 'stable':
        return noLand
          ? []
          : [
              ['flanker', p.age < 2 ? 3 : 1],
              ['royalGuard', taste.cavalry * 2],
            ];
      case 'siege':
        return [
          ['breacher', n('breacher') < 4 ? 3 : 0],
          ['spinethrower', n('spinethrower') < 4 ? 2 : 0],
          ['powderback', n('powderback') < 5 ? 5 : 0],
        ];
      case 'aerie':
        return [
          ['skyback', n('skyback') < (noLand ? 8 : 3) ? 1 : 0],
          ['skylancer', (taste.air + (noLand ? 3 : 0)) * 1.5 + flying * 5],
          ['skybomber', (taste.air + (noLand ? 3 : 0)) * 1.6],
        ];
      case 'castle':
        return world.limits.wide &&
          noLand &&
          UNITS[FACTIONS[p.faction].unique].domain === 'land' &&
          military.length > 30
          ? []
          : [[FACTIONS[p.faction].unique, 5]];
      case 'shrine': {
        const shamans = world.units.filter((u) => u.owner === p.id && u.type === 'shaman');
        return [['shaman', shamans.length < 2 ? 1 : 0]];
      }
      case 'dock':
        if (
          t.fishers.length < (world.map.kind === 'isles' ? 7 : 4) &&
          world.ress.some((r) => r.type === 'fish')
        ) {
          return [['fishingShip', 5]];
        }
        if (ships) {
          return [['transport', 5]];
        }
        if (hasFleet(t)) {
          return p.age ? [['marshRanger', noLand ? 2 : 0.5], ...shipWishes(t)] : [];
        }
        return p.age
          ? [
              ['marshRanger', noLand ? 5 : 1.5],
              ['galley', noLand ? 3 : n('galley') < 4 ? 1.5 : 0],
              ['fireShip', n('fireShip') < 3 ? 0.8 : 0],
              ['tideRider', n('tideRider') < 4 ? 1 : 0],
              ['cannonGalleon', noLand && n('cannonGalleon') < 4 ? 3 : 0],
            ]
          : [];
      default:
        return [];
    }
  };
  const star = ships || ending ? null : favourite(t, military);
  for (const b of star ? [...star.at, ...t.done.filter((b) => !star.at.includes(b))] : t.done) {
    if (ships && full && b.type !== 'dock') {
      continue; // the last places are for ships, or nobody could ever leave the island
    }
    if (ending && b.type !== 'siege') {
      continue;
    }
    if (b.q.length > (p.age > 1 ? 1 : 0)) {
      continue;
    }
    const wishes = wishesAt(b.type).filter(([type, weight]) => weight > 0 && !unitOk(p, type));
    if (!wishes.length) {
      continue;
    }
    let r = world.R() * wishes.reduce((sum, w) => sum + w[1], 0);
    let pick = wishes[0][0];
    for (const [type, weight] of wishes) {
      r -= weight;
      if (r <= 0) {
        pick = type;
        break;
      }
    }
    if (star?.at.includes(b) && world.R() < SURE) {
      pick = star.type;
    }
    const { cost } = p.us[pick];
    // ships and the first rams do not wait for the favourite
    const first = b.type === 'dock' || (b.type === 'siege' && rams < RAMS / 2);
    const free = first || pick === star?.type || leaves(t, cost, star);
    if (free && afford(t, cost) && click(t, b)) {
      train(world, p.id, b.id, pick);
    }
  }
}

export function fetchRelics(t: Turn): void {
  const { world, p } = t;
  for (const m of t.units) {
    if (m.type !== 'shaman' || m.ord || m.inside) {
      continue;
    }
    const shrine = t.done.find((b) => b.type === 'shrine');
    if (m.relic && shrine) {
      if (!act(t, SEND)) {
        return;
      }
      m.ord = { t: 'garrison', id: shrine.id };
      continue;
    }
    const relic = world.ress
      .filter(
        (r) =>
          r.type === 'relic' && p.exp[(r.z | 0) * world.N + (r.x | 0)] && reachable(world, m, r),
      )
      .sort((a, b) => hypot(a.x - m.x, a.z - m.z) - hypot(b.x - m.x, b.z - m.z))[0];
    if (relic && act(t, SEND)) {
      m.ord = { t: 'relic', id: relic.id };
    }
  }
}
