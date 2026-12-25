// Plays a battle and records a hash of its whole state at regular points.
// The traces in fixtures/ were made by the JavaScript game before it became TypeScript. A change that makes one of them
// differ changes how the game plays: old saves drift, and two versions can no longer meet online.
import {
  World,
  type BattleConfig,
  type BuildingId,
  type Command,
  type DifficultyId,
  type FactionId,
  type FormationId,
  type LandRules,
  type MapId,
  type StanceId,
  type StartId,
  type UnitId,
  type UntrustedCommand,
} from '../../src/index.ts';

export interface Recording {
  name: string;
  map: MapId;
  size: number;
  land?: LandRules;
  seed: number;
  start: StartId;
  ticks: number;
  /** Players with a seeded person at the keyboard. */
  people?: number[];
  players: [faction: FactionId, ai: DifficultyId | null, team: number][];
  /** One entry at the start and one every 400 ticks. */
  trace: string[];
}

const EVERY = 400;

/** FNV-1a over the UTF-16 units of a string. */
export function hashText(text: string, h = 0x811c9dc5): number {
  for (let i = 0; i < text.length; i++) {
    h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  }
  return h >>> 0;
}

/** JSON with the keys in order, so that only values count and not the order they were set in. */
export function canonical(v: unknown): string {
  if (Array.isArray(v)) {
    return `[${v.map(canonical).join()}]`;
  }
  if (v && typeof v === 'object') {
    const entries = Object.entries(v)
      .filter(([, value]) => value !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : 1));
    return `{${entries.map(([k, value]) => `${JSON.stringify(k)}:${canonical(value)}`).join()}}`;
  }
  return JSON.stringify(v === undefined ? null : v);
}

export const hashWorld = (w: World): string =>
  `${hashText(canonical(w.save())).toString(36)}.${w.sum().toString(36)}`;

const COLORS = ['#c62f1f', '#2c5fd0', '#2f8f4e', '#e0b526', '#17a79a', '#8d4fc4'];
export const configOf = (c: Omit<Recording, 'name' | 'ticks' | 'trace'>): BattleConfig => ({
  map: c.map,
  size: c.size,
  ...(c.land && { land: c.land }),
  seed: c.seed,
  start: c.start,
  popCap: 150,
  players: c.players.map(([faction, ai, team], i) => ({
    name: `P${i + 1}`,
    faction,
    color: COLORS[i],
    team,
    ai,
  })),
});

const STANCES: StanceId[] = ['aggressive', 'defensive', 'stand', 'passive'];
const FORMS: FormationId[] = ['line', 'box', 'stagger', 'flank'];
const HOUSES: BuildingId[] = [
  'house',
  'mill',
  'lumber',
  'mining',
  'barracks',
  'farm',
  'dock',
  'tower',
  'castle',
  'stable',
  'range',
  'aerie',
  'shrine',
  'market',
  'siege',
  'blacksmith',
  'gate',
  'wall',
  'palisade',
];
const TRAINED: UnitId[] = [
  'villager',
  'militia',
  'spearman',
  'archer',
  'skirmisher',
  'duneRunner',
  'flanker',
  'royalGuard',
  'breacher',
  'spinethrower',
  'powderback',
  'skyback',
  'skylancer',
  'skybomber',
  'shaman',
  'fishingShip',
  'transport',
  'galley',
  'fireShip',
  'cannonGalleon',
  'tideRider',
  'marshRanger',
  'tyrantRider',
  'riverReaper',
  'boneTyrant',
  'siegeWarden',
];
/** What a broken or hostile client might send. */
const NONSENSE: UntrustedCommand[] = [
  ['nonsense'],
  ['train', 'x', '__proto__', 1e9],
  ['place', 'constructor', 0, [1, 1]],
  ['smart', [1, 2, 'a'], NaN, 1e9, -4],
  ['move', null, 'a'],
  ['cancel', -1, 9],
];

/**
 * A person at the keyboard: seeded, and it uses every kind of order, good and bad. Those who were recorded before
 * villagers could fish meant a walk to the shore when they clicked on a shoal, and still do: `fishes` is for the others.
 */
function person(pid: number, seed: number, fishes: boolean): (w: World) => string | undefined {
  let s = seed;
  const R = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const of = <T>(list: readonly T[]): T => list[Math.floor(R() * list.length)];
  const some = (list: readonly { id: number }[], p: number) =>
    list.filter(() => R() < p).map((e) => e.id);

  const choose = (w: World): Command | UntrustedCommand | undefined => {
    const us = w.units.filter((u) => u.owner === pid);
    const bs = w.blds.filter((b) => b.owner === pid);
    if (!us.length && !bs.length) {
      return undefined;
    }
    const base = bs[0] || us[0];
    const V = us.filter((u) => u.type === 'villager');
    const x = base.x + (R() - 0.5) * 34;
    const z = base.z + (R() - 0.5) * 34;
    const k = Math.floor(R() * 20);
    const queue = R() < 0.25;
    const near = w.ress.filter((r) => Math.hypot(r.x - base.x, r.z - base.z) < 24);
    const nowhere = { id: 0, x, z };
    if (k < 3) {
      const r = of(near.length ? near : [nowhere]);
      const walk = !fishes && w.get(r.id)?.type === 'fish';
      return ['smart', some(V, 0.5), r.x, r.z, walk ? 0 : r.id, 'line', queue];
    }
    if (k < 6) {
      return ['train', bs.map((b) => b.id), of(TRAINED), 1 + Math.floor(R() * 5)];
    }
    if (k < 9) {
      const X = Math.round(x);
      const Z = Math.round(z);
      const type = of(HOUSES);
      return ['place', type, R() < 0.5 ? 1 : 0, [X, Z, X + 1, Z, Z, X], some(V, 0.4), queue];
    }
    switch (k) {
      case 9: {
        const foe = of([...w.units, ...w.blds]);
        return ['smart', some(us, 0.7), foe.x, foe.z, foe.id, of(FORMS), queue, R() < 0.2];
      }
      case 10:
        return ['move', some(us, 0.5), x, z, of(['move', 'amove', 'patrol']), of(FORMS), queue];
      case 11:
        return ['rally', bs.map((b) => b.id), x, z, near.length && R() < 0.5 ? of(near).id : 0];
      case 12:
        return ['stance', some(us, 0.5), of(STANCES)];
      case 13: {
        const b = of<{ id: number; type: BuildingId }>(bs.length ? bs : [{ id: 0, type: 'tc' }]);
        const techs = w.techsAt(w.players[pid], b.type);
        return ['research', b.id, techs.length ? of(techs).id : 'loom'];
      }
      case 14:
        return ['trade', of(['f', 'w', 's']), R() < 0.5];
      case 15:
        return R() < 0.5 ? ['bell'] : ['stop', some(us, 0.3)];
      case 16:
        return ['eject', of<{ id: number }>(bs.length ? bs : [{ id: 0 }]).id];
      case 17: {
        const b = bs.find((q) => q.q.length);
        return b ? ['cancel', b.id, 0, b.q[0].id] : ['destroy', R() < 0.2 ? some(us, 0.05) : []];
      }
      case 18: {
        const b = of(bs.length ? bs : [nowhere]);
        return ['smart', some(us, 0.3), b.x, b.z, b.id, 'line', queue, R() < 0.7];
      }
      default:
        return of(NONSENSE);
    }
  };
  return (w) => {
    if (w.players[pid].dead) {
      return undefined;
    }
    const o = choose(w);
    if (!o) {
      return undefined;
    }
    const dry = w.execUntrusted(pid, o, true);
    const done = w.execUntrusted(pid, o);
    return `${dry}/${done}`;
  };
}

/** Plays a recording again and returns its trace. */
export function replay(c: Omit<Recording, 'trace'>): string[] {
  const w = new World(configOf(c));
  const out = [hashWorld(w)];
  const people = (c.people || []).map((p) => person(p, 77 + p, (c.land ?? 0) > 2));
  // once in the middle: save, load and go on, the way a network battle repairs itself
  const reloadAt = Math.floor(c.ticks / 2 / EVERY) * EVERY + 7;
  let events = hashText('');
  for (let i = 1; i <= c.ticks; i++) {
    if (i % 25 === 0) {
      for (const p of people) {
        events = hashText(String(p(w)), events);
      }
    }
    w.step();
    for (const e of w.ev) {
      events = hashText(canonical(e.t === 'gone' ? { t: 'gone', id: e.e.id } : e), events);
    }
    w.ev.length = 0;
    if (i === reloadAt) {
      w.reload(JSON.parse(JSON.stringify(w.save())));
    }
    if (i % EVERY === 0) {
      out.push(`${hashWorld(w)}.${events.toString(36)}`);
    }
  }
  return out;
}
