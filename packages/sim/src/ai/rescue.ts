// A computer player helps an ally who called. It sends part of its soldiers and keeps a guard at home. They walk there,
// fight whoever attacks, stay while there is danger, and go home. Until then nothing else in ai/ gives them orders.
import type { DifficultyId } from '../data/ids.ts';
import { UNITS } from '../data/units.ts';
import { hypot } from '../exact.ts';
import { reachable } from '../movement.ts';
import { canHit, moveGroup } from '../orders.ts';
import type { Raid } from '../raid.ts';
import { raidOn } from '../raid.ts';
import { sees } from '../sight.ts';
import { DT } from '../time.ts';
import type { Aid, CallAnswer, Mind, MoveKind, Player, Point, Unit } from '../types.ts';
import type { World } from '../world.ts';
import { act, SEND } from './hands.ts';
import type { Turn } from './turn.ts';
import { idsOf, isMilitary } from './turn.ts';

/** The most of its soldiers that are away to help at one time. */
const SHARE: Record<DifficultyId, number> = { easy: 0.5, normal: 0.65, hard: 0.65, brutal: 0.65 };
/** Of those at home this part stays, and of those marching to an attack this part goes on. */
const GUARD = 0.4;
const MARCH = 0.5;
/** The part of that share it sends when nobody called. */
const UNASKED = 0.75;
/** With fewer soldiers than this it sends nobody, and fewer than PARTY are no help. */
const ARMY = 4;
const PARTY = 2;
/** Against more enemies than this for each friend soldiers would only be lost, so nobody goes there or stays. */
const HOPELESS = 1.5;
/** Tiles around its town center that count as home. */
const TOWN = 30;
/** Tiles from the fight at which they stop marching and look for enemies, and at which they are called back to it. */
const NEAR = 14;
const LEASH = 24;
/** Tiles around the fight in which an enemy is a danger. */
const DANGER = 18;
/** Seconds without an enemy before they turn back on the way, and before they leave the place. */
const DOUBT = 25;
const CALM = 12;
/** Seconds in which they have to get at an enemy who is there. */
const HUNT = 35;
/** From here on a unit is fast and does not wait for those on foot. */
const FAST = 1.35;

const far = (a: Point, b: Point): number => hypot(a.x - b.x, a.z - b.z);
const isFighting = (u: Unit): boolean => u.ord?.t === 'attack' || (u.ord?.t === 'amove' && !!u.tgt);

/** Ids of all who are away to help. */
export const helpers = (ai: Mind): ReadonlySet<number> =>
  new Set(ai.aid?.flatMap((a) => a.ids) ?? []);

/** The time by which they have to be there: enough for a long way round. */
function deadline(world: World, us: readonly Unit[], to: Point): number {
  return world.time + 40 + 4 * Math.max(0, ...us.map((u) => far(u, to) / world.S(u).speed));
}

/** Decides at once whom to send to an ally under attack, and sends them. `called` is not set when nobody asked for it. */
export function answerCall(
  world: World,
  p: Player,
  ai: Mind,
  to: Player,
  raid: Raid,
  called = true,
): CallAnswer {
  const old = ai.aid?.find((a) => a.to === to.id);
  const there = old ? membersOf(world, p, old) : [];
  const had = there.length;
  const say = (n: number, why?: CallAnswer['why']): CallAnswer => ({
    p: p.id,
    n,
    ...(had && { had }),
    ...(why && { why }),
  });
  const at = { x: raid.x, z: raid.z };
  const away = helpers(ai);
  const crews = new Set(ai.ferries?.flatMap((f) => f.crew));
  // unasked, nobody leaves an attack
  const band = new Set(!called && ai.attack ? ai.band : []);
  const army = world.units.filter(
    (u) => u.owner === p.id && !u.dead && isMilitary(u) && !UNITS[u.type].siegeDmg,
  );
  const own = raidOn(world, p);
  if (own && far(own, ai.home) < TOWN) {
    const guard = army.filter((u) => !u.inside && far(u, ai.home) < TOWN).length;
    // no time for others when the enemies outnumber the guard
    if (own.foes.length > guard) {
      return say(0, 'attacked');
    }
  }
  // a call brings more, and also those who march to an attack
  const share = SHARE[p.aiLevel ?? 'normal'] * (called ? 1 : UNASKED);
  const spare = Math.floor(army.length * share) - away.size;
  const wanted = called ? Math.ceil(raid.foes.length * 1.5) + 3 : raid.foes.length + 2;
  const need = Math.max(called ? 6 : 4, wanted) - had;
  const free = army.filter(
    (u) =>
      !u.inside &&
      !away.has(u.id) &&
      !crews.has(u.id) &&
      !band.has(u.id) &&
      u.id !== ai.scout &&
      UNITS[u.type].cat !== 'siege',
  );
  // whoever has met the enemy stays in that fight
  const ready = free.filter((u) => !isFighting(u));
  const able = ready
    .filter((u) => raid.foes.some((f) => canHit(u, f) && reachable(world, u, f)))
    .map((u) => ({ u, t: far(u, at) / world.S(u).speed, home: far(u, ai.home) < TOWN }))
    .sort((a, b) => a.t - b.t);
  const atHome = able.filter((a) => a.home).length;
  const left = {
    home: Math.floor(atHome * (1 - GUARD)),
    march: called ? Math.floor((able.length - atHome) * (ai.attack ? 1 - MARCH : 1)) : 0,
  };
  const sent: Unit[] = [];
  for (const { u, home } of able) {
    if (sent.length < Math.min(spare, need) && left[home ? 'home' : 'march']-- > 0) {
      sent.push(u);
    }
  }
  const enough = friends(world, p, at) + sent.length;
  if (sent.length < PARTY || raid.foes.length > enough * HOPELESS) {
    sent.length = 0;
  }
  if (!had && !sent.length) {
    if (army.length < ARMY || !free.length) {
      return say(0, 'few');
    }
    if (ready.length && !able.length) {
      return say(0, 'way');
    }
    return say(0, ai.attack ? 'away' : 'few');
  }
  if (ai.attack && sent.length) {
    // the attack goes on with the others, and does not count these as lost
    ai.start = Math.max(1, (ai.start ?? 0) - sent.length);
  }
  const all = [...there, ...sent];
  const aid: Aid = {
    ...at,
    to: to.id,
    ids: idsOf(all),
    step: 'go',
    seen: world.time,
    until: deadline(world, all, at),
  };
  // those who are already there or on their way home are called to the new place too
  ai.aid = [...(ai.aid ?? []).filter((a) => a !== old), aid];
  // with no hands for it now, they get their order when it looks again
  if (!ai.hands || ai.hands.left >= SEND) {
    march(world, all, at);
    if (ai.hands) {
      ai.hands.left -= SEND;
    }
  }
  return say(sent.length);
}

/** Soldiers of this side who are there already. */
const friends = (world: World, p: Player, at: Point): number =>
  world.units.filter(
    (u) =>
      u.owner && !world.foe(u.owner, p.id) && !u.inside && isMilitary(u) && far(u, at) < DANGER,
  ).length;

const membersOf = (world: World, p: Player, aid: Aid): Unit[] =>
  aid.ids
    .map((i) => world.getUnit(i))
    .filter((u) => u !== undefined)
    .filter((u) => u.owner === p.id && !u.dead && !u.inside);

/** One order for all. Riders and flyers go ahead, and the others keep together. */
function march(world: World, us: readonly Unit[], to: Point, kind: MoveKind = 'move'): void {
  moveGroup(world, [...us], to.x, to.z, kind);
  const fast = (u: Unit) => world.S(u).speed >= FAST;
  for (const g of [us.filter(fast), us.filter((u) => !fast(u))]) {
    const pace = Math.min(...g.map((u) => world.S(u).speed));
    for (const u of g) {
      if ((u.ord?.t === 'move' || u.ord?.t === 'amove') && u.ord.v !== undefined) {
        u.ord.v = pace;
      }
    }
  }
}

/** The same with the hands of a computer player. Without a hand free they wait for the order. */
function order(t: Turn, us: readonly Unit[], to: Point, kind?: MoveKind): void {
  if (us.length && act(t, SEND)) {
    march(t.world, us, to, kind);
  }
}

/** Every decision of a computer player goes through here before it commands the rest of its army. */
export function helpAllies(t: Turn): void {
  const { ai } = t;
  if (!ai.aid) {
    return;
  }
  const overrun = outnumbered(t);
  ai.aid = ai.aid.filter((aid) => carryOn(t, aid, overrun));
  if (!ai.aid.length) {
    delete ai.aid;
  }
}

/** Its own town is attacked by more than the guard can stop. */
function outnumbered({ world, p, ai, units, home }: Turn): boolean {
  const raid = raidOn(world, p);
  if (!raid || far(raid, home) >= TOWN) {
    return false;
  }
  const away = helpers(ai);
  const guards = units.filter(
    (u) => isMilitary(u) && !u.inside && !away.has(u.id) && far(u, home) < TOWN,
  );
  return raid.foes.length > guards.length;
}

/** Takes a rescue further. False when it is over. */
function carryOn(t: Turn, aid: Aid, overrun: boolean): boolean {
  const { world, p, home } = t;
  let us = membersOf(world, p, aid);
  if (!us.length) {
    return false;
  }
  const caller = world.players[aid.to];
  if (aid.step !== 'home') {
    if (!stays(t, aid, us) || overrun || !caller || caller.dead) {
      if (!act(t, SEND)) {
        return true; // they are called back when it looks again
      }
      aid.step = 'home';
      aid.until = deadline(world, us, home);
      march(world, us, home);
    }
  }
  if (aid.step === 'home') {
    // a ship cannot sail up to a town inland, and is home where it stops
    const moored = (u: Unit) => UNITS[u.type].cat === 'ship' && !u.ord;
    us = us.filter((u) => far(u, home) >= NEAR && !moored(u));
    travel(t, us, home);
  }
  aid.ids = idsOf(us);
  return us.length > 0 && (aid.step !== 'home' || world.time < aid.until);
}

/** Sends them on to the fight and into it. False when there is nothing left to do. */
function stays(t: Turn, aid: Aid, us: readonly Unit[]): boolean {
  const { world, p } = t;
  const near = us.filter((u) => far(u, aid) < NEAR);
  const foes = world.units.filter(
    (f) =>
      f.owner &&
      world.foe(f.owner, p.id) &&
      isMilitary(f) &&
      !f.dead &&
      !f.inside &&
      far(f, aid) < DANGER &&
      sees(world, p.id, f) &&
      us.some((u) => canHit(u, f) && reachable(world, u, f)),
  );
  if (aid.step === 'go') {
    if (near.length) {
      aid.step = 'stay';
      aid.seen = world.time;
    } else if (world.time > aid.until) {
      return false;
    } else if (foes.length) {
      aid.seen = world.time;
    }
  }
  if (near.length && foes.length > friends(world, p, aid) * HOPELESS) {
    return false;
  }
  if (aid.step === 'stay' && us.some((u) => far(u, aid) < LEASH && isFighting(u))) {
    aid.seen = world.time;
  }
  if (world.time - aid.seen > (foes.length ? HUNT : aid.step === 'go' ? DOUBT : CALM)) {
    return false;
  }
  travel(
    t,
    us.filter((u) => far(u, aid) >= (isFighting(u) ? LEASH : NEAR)),
    aid,
  );
  order(
    t,
    near.filter((u) => u.ord?.t === 'move'),
    aid,
    'amove',
  );
  const idle = near.filter((u) => !u.ord);
  const [next] = foes
    .filter((f) => idle.some((u) => canHit(u, f) && reachable(world, u, f)))
    .sort((a, b) => far(a, aid) - far(b, aid));
  if (next) {
    order(t, idle, next, 'amove');
  }
  return true;
}

/** On the way they strike back at soldiers who strike them, and leave towers and towns alone. */
function travel(t: Turn, us: readonly Unit[], to: Point): void {
  const { world } = t;
  const beset = (u: Unit): boolean =>
    u.lastHit !== undefined &&
    world.tick - u.lastHit < 3 / DT &&
    world.units.some(
      (f) => f.owner && world.foe(f.owner, u.owner) && canHit(u, f) && far(f, u) < 6,
    );
  const held = us.filter(beset);
  order(
    t,
    held.filter((u) => u.ord?.t === 'move' || !u.ord),
    to,
    'amove',
  );
  order(
    t,
    us.filter((u) => !held.includes(u) && u.ord?.t !== 'move'),
    to,
  );
}
