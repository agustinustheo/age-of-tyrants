// What kind of attack comes next, how large, when and from which side. All chance comes from world.R.
import { BUILDINGS } from '../data/buildings.ts';
import { FACTIONS } from '../data/factions.ts';
import type { BuildingId, DifficultyId } from '../data/ids.ts';
import { UNITS } from '../data/units.ts';
import { atan2, cos, hypot, sin } from '../exact.ts';
import type { AttackKind, Building, AttackPlan, Point, Unit } from '../types.ts';
import type { World } from '../world.ts';
import { invades } from './invasion.ts';
import type { Turn } from './turn.ts';

type Range = readonly [from: number, to: number];
type Chosen = Exclude<AttackKind, 'counter'> | 'grow';

interface Style {
  /** How often it chooses each kind, compared with the others. */
  likes: Partial<Record<Chosen, number>>;
  /** How likely it goes round to another side of the town first. */
  flank: number;
  /** How likely it strikes back when an attack on its town is over. */
  counter: number;
  /** Size of the first attack and of later ones, as a part of what it has in mind. */
  first: Range;
  size: Range;
  /** Seconds between two attacks. */
  pause: Range;
}

/** Squire comes seldom and straight on. The better ones have more ideas. */
const STYLES: Record<DifficultyId, Style> = {
  easy: {
    likes: { push: 4, grow: 1 },
    flank: 0.2,
    counter: 0,
    first: [1, 1.3],
    size: [0.75, 1.2],
    pause: [180, 330],
  },
  normal: {
    likes: { push: 4, big: 1, grow: 0.8, raid: 2, feint: 0.5, air: 1, sea: 1 },
    flank: 0.4,
    counter: 0.3,
    first: [1, 1.35],
    size: [0.7, 1.3],
    pause: [15, 80],
  },
  hard: {
    likes: { push: 3, big: 1.2, grow: 0.5, raid: 2, feint: 1.5, air: 1.5, sea: 1 },
    flank: 0.55,
    counter: 0.6,
    first: [0.85, 1.35],
    size: [0.7, 1.35],
    pause: [10, 65],
  },
  brutal: {
    likes: { push: 3, big: 1.5, grow: 0.3, raid: 2, feint: 1.5, air: 1.5, sea: 1 },
    flank: 0.6,
    counter: 0.8,
    first: [0.85, 1.35],
    size: [0.7, 1.4],
    pause: [5, 55],
  },
};
const LONGER: Record<'grow' | 'big', Range> = { grow: [80, 200], big: [40, 110] };
const BIG: Range = [1.4, 1.75];

/** Where villagers work far from their town center. */
const CAMPS: readonly BuildingId[] = ['lumber', 'mining', 'mill', 'farm', 'market'];
/** Tiles from the enemy's town center at which an army gathers that comes from another side. */
const AROUND = 27;
/** Fewest ships or flyers who strike alone. */
const WING = 5;
/** How many go on a raid. */
const PARTY: Range = [4, 9];

const between = (world: World, [a, b]: Range): number => a + world.R() * (b - a);
const styleOf = (t: Turn): Style => STYLES[t.p.aiLevel ?? 'normal'];

/** Decides on the next attack, and rests until then. */
export function planNext(t: Turn, force: readonly Unit[], fleet: readonly Unit[]): AttackPlan {
  const { world, p, ai, D } = t;
  const style = styleOf(t);
  if (!ai.wave) {
    // the first one is a plain attack, and never earlier than its level allows
    ai.rest = Math.max(ai.rest ?? 0, (D.calm ?? 0) + world.R() * 100);
    return { kind: 'push', size: between(world, style.first) };
  }
  const taste = FACTIONS[p.faction].ai;
  const lean: Partial<Record<Chosen, number>> = {
    raid: (taste.cavalry + taste.air) / 2.5,
    air: taste.air / 0.8,
    // the longer a battle lasts, the more it wants to end it
    big: ((taste.infantry + taste.siege) / 3) * (1 + world.time / 1200),
    sea: taste.ship ?? 1,
  };
  const able: Partial<Record<Chosen, boolean>> = {
    // across the sea a few are soon lost
    raid: !t.noLand && force.length >= PARTY[0] + 1 && seesCamp(t),
    feint: !t.noLand,
    // they strike together with the transports there
    air: !invades(t) && flyers(force).length >= WING,
    sea: fleet.length >= WING,
  };
  const kinds = (Object.entries(style.likes) as [Chosen, number][]).filter(
    ([k]) => able[k] ?? true,
  );
  // nobody likes to do the same again
  const weights = kinds.map(
    ([k, n]) => [k, n * (lean[k] ?? 1) * (k === ai.last && k !== 'push' ? 0.3 : 1)] as const,
  );
  let r = world.R() * weights.reduce((sum, w) => sum + w[1], 0);
  let kind: Chosen = 'push';
  for (const [k, n] of weights) {
    r -= n;
    if (r <= 0) {
      kind = k;
      break;
    }
  }
  const longer = kind === 'grow' || kind === 'big' ? between(world, LONGER[kind]) : 0;
  ai.rest = Math.max(ai.rest ?? 0, world.time + between(world, style.pause) + longer);
  return {
    kind: kind === 'grow' ? 'push' : kind,
    size: Math.max(t.noLand ? 1 : 0, between(world, kind === 'big' ? BIG : style.size)),
  };
}

/** An attack on its town is over. Those who are left may strike back at once. */
export function strikeBack(t: Turn, force: readonly Unit[], foe: number): void {
  const { world, p, ai, D, home } = t;
  const q = world.players[foe];
  const enough = force.length >= Math.max(8, Math.min(ai.target, D.most ?? 70) * 0.5);
  if (!ai.wave || !p.age || !enough || !q || q.dead || !world.foe(p.id, foe)) {
    return;
  }
  const beaten = !world.units.some(
    (u) => u.owner === foe && UNITS[u.type].atk && hypot(u.x - home.x, u.z - home.z) < 26,
  );
  if (beaten && world.R() < styleOf(t).counter) {
    ai.plan = { kind: 'counter', size: t.noLand ? 1 : 0.5 };
    ai.foe = foe;
    ai.rest = world.time;
  }
}

const flyers = (us: readonly Unit[]): Unit[] => us.filter((u) => UNITS[u.type].domain === 'air');
const speedOf = (t: Turn, u: Unit): number => t.world.S(u).speed;

/** Those who go when it is not everyone, or null when it cannot do this now. */
export function partyOf(t: Turn, kind: AttackKind, force: Unit[], fleet: Unit[]): Unit[] | null {
  switch (kind) {
    case 'air': {
      const wing = flyers(force);
      return wing.length >= WING ? wing : null;
    }
    case 'sea':
      return fleet.length >= WING ? fleet : null;
    case 'raid':
    case 'feint': {
      const most = Math.floor(force.length * 0.75);
      const n = Math.min(most, Math.floor(between(t.world, PARTY)));
      const riders = force
        .filter((u) => UNITS[u.type].cat !== 'siege')
        .sort((a, b) => speedOf(t, b) - speedOf(t, a))
        .slice(0, n);
      return riders.length >= PARTY[0] ? riders : null;
    }
    default:
      return null;
  }
}

/** Where villagers of the enemy work, as far as it has seen that. */
const campsOf = ({ world, p, ai }: Turn): Building[] =>
  world.blds.filter(
    (b) =>
      b.owner === ai.foe && CAMPS.includes(b.type) && p.exp[(b.z | 0) * world.N + (b.x | 0)] === 1,
  );
const seesCamp = (t: Turn): boolean => campsOf(t).length > 0;

/** One of the camps furthest from the enemy's town center. */
export function campOf(t: Turn): Building | null {
  const { world, ai } = t;
  const theirs = world.blds.filter((b) => b.owner === ai.foe);
  const tc = theirs.find((b) => b.type === 'tc') ?? theirs[0];
  const far = campsOf(t)
    .sort((a, b) => hypot(b.x - tc.x, b.z - tc.z) - hypot(a.x - tc.x, a.z - tc.z))
    .slice(0, 3);
  return far.length ? far[Math.floor(world.R() * far.length)] : null;
}

/** A place beside the enemy's town from which to strike it from another side, or null to go straight there. */
export function wayRound(t: Turn, band: readonly Unit[]): Point | null {
  const { world, ai, home } = t;
  const tc = world.blds.find((b) => b.owner === ai.foe && !BUILDINGS[b.type].wall);
  if (!tc || t.noLand || band.length < 6 || world.R() >= styleOf(t).flank) {
    return null;
  }
  const turn = (0.9 + world.R() * 0.9) * (world.R() < 0.5 ? -1 : 1);
  const a = atan2(home.x - tc.x, home.z - tc.z) + turn;
  const x = tc.x + sin(a) * AROUND;
  const z = tc.z + cos(a) * AROUND;
  if (x < 3 || z < 3 || x > world.N - 3 || z > world.N - 3) {
    return null;
  }
  const { nav } = world;
  const land = nav.compAt(band[0].x, band[0].z, 0);
  const q = nav.nearest(x, z, 0, land, -1, 6);
  return q && { x: q[0], z: q[1] };
}
