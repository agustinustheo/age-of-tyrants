// Training an army, scouting, defending and attacking.
import { BUILDINGS } from '../data/buildings.ts';
import { amount } from '../data/cost.ts';
import { FACTIONS } from '../data/factions.ts';
import type { BuildingId, FormationId, UnitId } from '../data/ids.ts';
import { UNITS } from '../data/units.ts';
import { rectOf } from '../entities.ts';
import { hypot } from '../exact.ts';
import { reachable } from '../movement.ts';
import { moveGroup } from '../orders.ts';
import { train } from '../production.ts';
import { unitOk } from '../rules.ts';
import type { Building, Mind, Player, Point, Spot, Unit } from '../types.ts';
import type { World } from '../world.ts';
import { commandFleet, hasFleet, shipWishes } from './fleet.ts';
import {
  FOOT,
  FULL,
  STAY,
  invades,
  leastForce,
  strikers,
  strikesNow,
  surelyWins,
} from './invasion.ts';
import { wantsShips } from './overseas.ts';
import { helpers } from './rescue.ts';
import type { Turn } from './turn.ts';
import { afford, idsOf, isMilitary } from './turn.ts';

const WAVE_FORMATIONS: readonly FormationId[] = ['line', 'box', 'stagger', 'flank'];

/** Tiles that a neighbour seems further away than the one before them. */
const NEXT = 4;

/** Largest army a computer player waits for before it sets out across the sea. */
const FLOCK = 34;

export function commandArmy(t: Turn): void {
  const { world, p, ai, D, home } = t;
  const military = t.units.filter((u) => isMilitary(u) && !u.inside);
  const away = helpers(ai);
  const here = military.filter((u) => !away.has(u.id));
  const ships = here.filter((u) => UNITS[u.type].domain === 'water');
  // where it has a fleet, that fights a war of its own
  const fleet = hasFleet(t) ? [] : ships;
  if (hasFleet(t)) {
    commandFleet(t, ships);
  }
  const army = here.filter((u) => UNITS[u.type].domain !== 'water');
  if (ai.ferries?.length || t.abroad.length) {
    // the price of a camp on the next island
    t.reserved = { ...t.reserved, w: amount(t.reserved, 'w') + 120 };
  }
  if (p.pop < p.cap && !t.saving) {
    trainArmy(t, military);
  }
  scout(t, army);
  const overseas = world.limits.wide && t.noLand;
  const force = army.filter(
    (u) =>
      (u.id !== ai.scout || world.time > world.limits.scouting) &&
      // who cannot cross the water guards the town, or waits for a ship
      (!overseas || !!t.threat || crosses(u)),
  );
  const invasion = overseas && invades(t);
  /** With no room for more it goes with those it has. */
  const eager = overseas && p.pop >= (world.cfg.popCap || 200) - 12 ? (invasion ? FULL : 0.3) : 1;
  const least = invasion ? leastForce(t) : ai.target;
  if (t.threat) {
    defend(t, force, fleet, t.threat);
  } else if (ai.attack) {
    carryOnAttack(t, force, fleet);
  } else if (
    ((invasion ? strikers(t, force, army) : force.length) >=
      Math.min(least, D.most || (overseas ? FLOCK : 70)) * eager ||
      (overseas &&
        ai.wave > 0 &&
        (invasion ? surelyWins(t, force) : outnumbers(world, ai, force)))) &&
    world.time > (ai.rest || D.calm || 0) &&
    (p.age > 0 || p.aiLevel === 'brutal')
  ) {
    if (!invasion || strikesNow(t)) {
      startAttack(t, force, fleet);
    }
  } else if (ai.n % 10 === 0) {
    // stragglers come home
    const far = force.filter((u) => !u.ord && hypot(u.x - home.x, u.z - home.z) > 14);
    if (far.length) {
      const x = home.x + 5 * Math.sign(world.N / 2 - home.x);
      const z = home.z + 5 * Math.sign(world.N / 2 - home.z);
      moveGroup(world, far, x, z, 'move');
    }
  }
}

/** Whether the enemy has too few left to stop these. */
function outnumbers(world: World, ai: Mind, force: readonly Unit[]): boolean {
  const guards = world.units.filter(
    (u) => u.owner === ai.foe && isMilitary(u) && UNITS[u.type].domain !== 'water',
  );
  return force.length >= 8 && force.length > guards.length;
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
  if (best) {
    moveGroup(world, [u], best[0], best[1], 'move');
  }
}

function defend(t: Turn, force: readonly Unit[], fleet: readonly Unit[], threat: Point): void {
  const { home } = t;
  const g = [...force, ...fleet].filter(
    (u) =>
      !u.ord ||
      u.ord.t === 'move' ||
      (u.ord.t === 'amove' && hypot(u.x - home.x, u.z - home.z) < 35),
  );
  if (g.length && t.ai.n % 3 === 0) {
    moveGroup(t.world, g, threat.x, threat.z, 'amove');
  }
}

/** Whoever is trained later waits for the next attack. Across the sea nobody flies after the others alone. */
const inBands = (t: Turn): boolean => !!t.D.bands || (t.world.limits.wide && t.noLand);

function carryOnAttack(t: Turn, force: Unit[], fleet: readonly Unit[]): void {
  const { world, p, ai, D, home } = t;
  const ids = ai.band;
  const bands = inBands(t);
  const band = bands && ids ? force.filter((u) => ids.includes(u.id)) : force;
  const strong = band.length > (ai.start ?? 0) * (invades(t) ? STAY : bands ? 0.45 : 0.3);
  const at = foeSpot(world, p, ai, band);
  if (!strong || !at) {
    ai.attack = 0;
    moveGroup(world, force, home.x + 4, home.z + 5, 'move');
    ai.rest = world.time + (D.rest || 25);
  } else if (ai.n % 6 === 0) {
    const g = band.filter((u) => !u.ord || u.ord.t === 'move');
    if (g.length) {
      moveGroup(world, g, at.x, at.z, 'amove', 'line');
    }
    const f = fleet.filter((u) => !u.ord);
    if (f.length) {
      moveGroup(world, f, at.x, at.z, 'amove');
    }
  }
}

function startAttack(t: Turn, force: Unit[], fleet: Unit[]): void {
  const { world, p, ai, D } = t;
  pickFoe(world, p, ai);
  const band = D.bands ? force.slice(0, Math.ceil(ai.target)) : force;
  const at = foeSpot(world, p, ai, band);
  if (!at) {
    return;
  }
  ai.attack = 1;
  ai.wave++;
  ai.start = band.length;
  if (inBands(t)) {
    ai.band = idsOf(band);
  }
  ai.target = Math.min(D.most || 70, ai.target * (D.grow || 1.28) + 2);
  moveGroup(world, band, at.x, at.z, 'amove', WAVE_FORMATIONS[ai.wave % 4]);
  if (fleet.length > 2) {
    moveGroup(world, fleet, at.x, at.z, 'amove');
  }
}

/** Picks the closest enemy, and finds out whether it can walk there. */
export function pickFoe(world: World, p: Player, ai: Mind): void {
  let foe: Player | null = null;
  let m = 1e9;
  for (const q of world.players) {
    if (q.id && !q.dead && q.team !== p.team) {
      const at =
        world.blds.find((b) => b.owner === q.id && b.type === 'tc') ||
        world.blds.find((b) => b.owner === q.id) ||
        // who lost every building but still has villagers is hunted down
        (world.limits.wide ? world.units.find((u) => u.owner === q.id && !u.inside) : undefined);
      if (!at) {
        continue;
      }
      // neighbours on vast land live about as far away: everyone looks to the next one around, or all of them would
      // march on the first player
      const n = world.players.length - 1;
      const turn = world.limits.vast ? ((q.id - p.id + n) % n) * NEXT : 0;
      const D = hypot(at.x - ai.home.x, at.z - ai.home.z) + turn;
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
    return world.units.find((u) => u.owner === ai.foe && !u.inside) ?? null;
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
  for (const b of t.done) {
    if (ships && full && b.type !== 'dock') {
      continue; // the last places are for ships, or nobody could ever leave the island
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
    if (afford(t, p.us[pick].cost)) {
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
      m.ord = { t: 'garrison', id: shrine.id };
      continue;
    }
    const relic = world.ress
      .filter(
        (r) =>
          r.type === 'relic' && p.exp[(r.z | 0) * world.N + (r.x | 0)] && reachable(world, m, r),
      )
      .sort((a, b) => hypot(a.x - m.x, a.z - m.z) - hypot(b.x - m.x, b.z - m.z))[0];
    if (relic) {
      m.ord = { t: 'relic', id: relic.id };
    }
  }
}
