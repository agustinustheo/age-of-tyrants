// A computer player keeps an eye on the towns of its allies. When one is really in danger it sends soldiers without
// being called, or strikes the town of whoever attacks while that is empty. A call (N) brings help at once and more of
// it: here it first has to notice, and it leaves alone what the ally can deal with.
import { BUILDINGS } from '../data/buildings.ts';
import type { DifficultyId } from '../data/ids.ts';
import { UNITS } from '../data/units.ts';
import { hypot } from '../exact.ts';
import type { Raid } from '../raid.ts';
import { raidOn } from '../raid.ts';
import type { Player, Unit, Watch } from '../types.ts';
import { mates } from './allies.ts';
import { due, free, SEND } from './hands.ts';
import { answerCall } from './rescue.ts';
import type { Turn } from './turn.ts';
import { isMilitary } from './turn.ts';

interface Care {
  /** How likely it helps, each time it thinks about an attack on an ally. */
  helps: number;
  /** How likely it strikes the attacker's empty town instead. */
  counters: number;
  /** Seconds until it understands how bad it is. */
  sees: number;
}
const CARE: Record<DifficultyId, Care> = {
  easy: { helps: 0.25, counters: 0, sees: 16 },
  normal: { helps: 0.55, counters: 0.1, sees: 10 },
  hard: { helps: 0.9, counters: 0.3, sees: 6 },
  brutal: { helps: 1, counters: 0.4, sees: 3 },
};
/** Fewest enemies that are a danger, and how many there have to be for each defender. */
const MANY = 4;
const ODDS = { computer: 0.7, person: 0.9 };
/** Tiles around the fight in which soldiers defend. */
const NEAR = 18;
/** Seconds without a blow after which an attack is over, and after which it thinks again about one that goes on. */
const OVER = 20;
const AGAIN = 30;
/** Soldiers for each one left in the attacker's town that make a counter-attack worth it, and the fewest who go. */
const EMPTY = 2;
const PARTY = 10;

export function watchAllies(t: Turn): void {
  const { world, p, ai } = t;
  const others = mates(world, p);
  if (!others.length || !due(t, 2)) {
    return;
  }
  const list = (ai.watch ?? []).filter((w) => world.time - w.last < OVER);
  for (const q of others) {
    const raid = raidOn(world, q);
    if (raid) {
      let w = list.find((w) => w.to === q.id);
      if (!w) {
        w = { to: q.id, t: world.time, last: 0 };
        list.push(w);
      }
      w.last = world.time;
      decide(t, q, raid, w);
    }
  }
  if (list.length) {
    ai.watch = list;
  } else {
    delete ai.watch;
  }
}

function decide(t: Turn, q: Player, raid: Raid, w: Watch): void {
  const { world, p, ai } = t;
  const care = CARE[p.aiLevel ?? 'normal'];
  if (
    world.time - w.t < care.sees ||
    (w.done !== undefined && world.time - w.done < AGAIN) ||
    !isDanger(t, q, raid) ||
    !free(t, SEND)
  ) {
    return;
  }
  w.done = world.time;
  if (world.R() < care.counters && strikesHome(t, raid)) {
    return;
  }
  if (world.R() < care.helps) {
    const left = ai.hands?.left ?? 0;
    answerCall(world, p, ai, q, raid, false);
    t.hands.used += left - (ai.hands?.left ?? 0);
  }
}

/** More than those who are there can stop. A person gets a little more time to do it alone. */
function isDanger({ world, p }: Turn, q: Player, raid: Raid): boolean {
  const near = (u: Unit) => hypot(u.x - raid.x, u.z - raid.z) < NEAR;
  const guards = world.units.filter(
    (u) => u.owner && !world.foe(u.owner, p.id) && isMilitary(u) && !u.inside && near(u),
  ).length;
  return raid.foes.length >= MANY && raid.foes.length > guards * ODDS[q.ai ? 'computer' : 'person'];
}

/** The attacker has left hardly anyone at home, and it has the soldiers to make use of that. */
function strikesHome(t: Turn, raid: Raid): boolean {
  const { world, ai } = t;
  const n = new Map<number, number>();
  for (const f of raid.foes) {
    n.set(f.owner, (n.get(f.owner) ?? 0) + 1);
  }
  const [foe] = [...n].sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(([id]) => id);
  const force = t.units.filter(
    (u) => isMilitary(u) && !u.inside && UNITS[u.type].domain !== 'water',
  ).length;
  const left =
    world.units.filter((u) => u.owner === foe && isMilitary(u)).length - (n.get(foe) ?? 0);
  const stands = world.blds.some((b) => b.owner === foe && !BUILDINGS[b.type].wall);
  if (ai.attack || ai.pact || t.threat || !ai.wave || !stands) {
    return false;
  }
  if (force < PARTY || force < left * EMPTY) {
    return false;
  }
  ai.plan = { kind: 'counter', size: 0.3, ask: 0 };
  ai.foe = foe;
  ai.rest = world.time;
  return true;
}
