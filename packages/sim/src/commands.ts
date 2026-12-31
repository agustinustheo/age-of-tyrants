// Every order a person gives comes through here as plain data, so a network match can pass it to the other players and
// play it on the same tick for everyone. With dry set nothing changes and the answer says what the order would do.
// Orders from the network are untrusted: anything malformed or about someone else's units is ignored.
import { aiInit } from './ai/mind.ts';
import { callAllies } from './call.ts';
import { BUILDINGS } from './data/buildings.ts';
import type { BuildingId, FormationId, UnitId } from './data/ids.ts';
import { FORMATIONS, STANCES } from './data/rules.ts';
import { unlockedUnits } from './data/select.ts';
import { TECHS } from './data/techs.ts';
import { UNITS } from './data/units.ts';
import { defeat, destroy } from './death.ts';
import { eject, ringBell } from './garrison.ts';
import { moveGroup, ownUnits, sendBuilders, stopUnits, unpen } from './orders.ts';
import { canPlace, place } from './placement.ts';
import { cancel, research, setRally, trade, train } from './production.ts';
import { setRepeat, setSaving } from './repeat.ts';
import { bCost, bldOk, can } from './rules.ts';
import { smart } from './smart.ts';
import { FOCUSES, ordered, setFocus } from './steady.ts';
import type {
  Answer,
  Building,
  Focus,
  MoveKind,
  Player,
  TradeKey,
  UntrustedCommand,
} from './types.ts';
import type { World } from './world.ts';

const MOVE_KINDS: readonly unknown[] = ['move', 'amove', 'patrol'] satisfies MoveKind[];
const TRADED: readonly unknown[] = ['f', 'w', 's'] satisfies TradeKey[];

const own = <K extends string>(table: Record<K, unknown>, k: unknown): k is K =>
  typeof k === 'string' && Object.hasOwn(table, k);
const isInt = (v: unknown): v is number => Number.isInteger(v);
const isMoveKind = (v: unknown): v is MoveKind => MOVE_KINDS.includes(v);
const isTraded = (v: unknown): v is TradeKey => TRADED.includes(v);
const idList = (v: unknown): number[] => {
  const seen = new Set<number>();
  if (Array.isArray(v)) {
    for (let i = 0; i < v.length && seen.size < 400; i++) {
      if (isInt(v[i])) seen.add(v[i]);
    }
  }
  return [...seen];
};
const idOf = (v: unknown): number => (isInt(v) ? v : 0);
const formation = (v: unknown): FormationId => (own(FORMATIONS, v) ? v : 'line');

export function execUntrusted(world: World, pid: number, c: UntrustedCommand, dry = false): Answer {
  const p = world.players[pid];
  const [op, a, b, d, e, f, g, h] = c;
  if (pid === 0) {
    return system(world, c, dry);
  }
  if (!p || p.dead) {
    return 'Unavailable';
  }
  const coord = (v: unknown) =>
    Math.max(0, Math.min(world.N, Number.isFinite(v) ? (v as number) : world.N / 2));
  const mine = (i: unknown): Building | undefined => {
    const t = world.getBuilding(idOf(i));
    return t?.owner === pid ? t : undefined;
  };
  switch (op) {
    case 'smart': {
      // ids, x, z, target, formation, queue, go inside
      const ids = idList(a);
      if (!dry) {
        unpen(world, pid, ids);
      }
      const done = smart(world, pid, ids, coord(b), coord(d), idOf(e), formation(f), !!g, dry, !!h);
      if (!dry) {
        ordered(world, pid, ids);
      }
      return done;
    }
    case 'move': {
      // ids, x, z, kind, formation, queue
      if (!dry && isMoveKind(e)) {
        const ids = idList(a);
        unpen(world, pid, ids);
        moveGroup(world, ownUnits(world, pid, ids), coord(b), coord(d), e, formation(f), !!g);
        ordered(world, pid, ids);
      }
      return null;
    }
    case 'rally':
      // buildings, x, z, target
      if (!dry) {
        for (const i of idList(a)) {
          if (mine(i)) {
            setRally(world, pid, i, coord(b), coord(d), idOf(e));
          }
        }
      }
      return null;
    case 'stop':
      if (!dry) {
        stopUnits(world, pid, idList(a));
        ordered(world, pid, idList(a));
      }
      return null;
    case 'stance':
      if (!dry && own(STANCES, b)) {
        for (const u of ownUnits(world, pid, idList(a))) {
          u.stance = b;
        }
      }
      return null;
    case 'train':
      // buildings, unit, how many
      return own(UNITS, b)
        ? trainSome(world, p, idList(a), b, dry ? 1 : Math.max(1, Math.min(5, Number(d) | 0)), dry)
        : 'Unavailable';
    case 'research': {
      // building, technology
      if (!own(TECHS, b)) {
        return 'Unavailable';
      }
      const why = research(world, pid, idOf(a), b, dry);
      if (!why && !dry && TECHS[b].ageUp && p.plan?.save) {
        setSaving(world, p, false, false);
      }
      return why;
    }
    case 'cancel': {
      // building, place in the queue, what stands there
      const t = mine(a);
      if (!t || dry) {
        return null;
      }
      const i = isInt(b) && t.q[b]?.id === d ? b : t.q.findIndex((q) => q.id === d);
      if (i >= 0) {
        cancel(world, pid, t.id, i);
      }
      return null;
    }
    case 'trade':
      // resource, buy
      return isTraded(a) ? trade(world, pid, a, !!b, dry) : 'Unavailable';
    case 'destroy':
      if (!dry) {
        destroy(world, pid, idList(a));
      }
      return null;
    case 'steady':
      // what villagers without an order gather most of, or nothing
      if (a !== null && !FOCUSES.includes(a as Focus)) {
        return 'Unavailable';
      }
      if (!dry) {
        setFocus(world, p, a as Focus | null);
      }
      return null;
    case 'repeat':
      // buildings, unit, on
      return own(UNITS, b) ? setRepeat(world, p, idList(a), b, !!d, dry) : 'Unavailable';
    case 'save':
      return setSaving(world, p, !!a, dry);
    case 'bell':
      return dry
        ? !world.units.some((u) => u.owner === pid && u.type === 'villager' && u.inside)
        : ringBell(world, pid);
    case 'call':
      // it says nothing about where: that is for the battle to know
      return callAllies(world, p, dry);
    case 'eject': {
      const t = world.get(idOf(a));
      if (!t || t.k === 'r' || t.owner !== pid || t.dead) {
        return null;
      }
      if (t.k === 'u' && (!UNITS[t.type].cap || !world.nav.nearest(t.x, t.z, 0, 0, -1, 3))) {
        return 'Sail closer to the shore first.';
      }
      if (!dry) {
        eject(world, t);
      }
      return null;
    }
    case 'place':
      // building, turned, [x, z, x, z ...], builders, add to their orders
      return own(BUILDINGS, a) && Array.isArray(d)
        ? placeAll(world, p, a, b ? 1 : 0, d, idList(e), !!f, dry)
        : 'Unavailable';
    case 'resign':
      // who is the last one left has won, even when the others resigned a moment ago
      if (!dry && world.players.some((q) => q.id && !q.dead && q.team !== p.team)) {
        defeat(world, p);
      }
      return null;
  }
  return 'Unavailable';
}

/** Trains n of a kind, each at the building with the shortest queue. */
function trainSome(
  world: World,
  p: Player,
  ids: readonly number[],
  type: UnitId,
  n: number,
  dry: boolean,
): string | null {
  for (let i = 0; i < n; i++) {
    const at = ids
      .map((id) => world.getBuilding(id))
      .filter((t) => t !== undefined)
      .filter((t) => t.owner === p.id && t.done && unlockedUnits(p.faction, t.type).includes(type))
      .sort((x, y) => x.q.length - y.q.length)[0];
    const why = at ? train(world, p.id, at.id, type, dry) : 'Unavailable';
    if (why) {
      return i ? null : why;
    }
  }
  return null;
}

/** Places the same building on many tiles, as for a wall. */
function placeAll(
  world: World,
  p: Player,
  type: BuildingId,
  rot: 0 | 1,
  tiles: readonly unknown[],
  builders: readonly number[],
  queue: boolean,
  dry: boolean,
): string | null {
  let n = 0;
  let why: string | null = null;
  for (let i = 0; i + 1 < tiles.length && i < 400; i += 2) {
    const x = tiles[i];
    const z = tiles[i + 1];
    if (!isInt(x) || !isInt(z)) {
      continue;
    }
    if (!can(p, bCost(p, type))) {
      why = 'Not enough resources.';
      break;
    }
    if (dry) {
      why = bldOk(world, p, type);
      if (canPlace(world, type, x, z, rot, p.id)) {
        n++;
      }
      continue;
    }
    const t = place(world, p.id, type, x, z, rot);
    if (t) {
      sendBuilders(world, p.id, builders, t.id, n > 0 || queue);
      n++;
    }
  }
  if (n && !dry) {
    ordered(world, p.id, builders);
  }
  if (n) {
    return null;
  }
  return (
    why ||
    (BUILDINGS[type].water
      ? 'Docks go on a shoreline, mostly over water.'
      : 'There is no room there.')
  );
}

/** From the match itself: a computer minds the town of someone who has gone. ['ai', player, on] */
function system(world: World, c: UntrustedCommand, dry: boolean): null {
  const [op, a, b] = c;
  const pid = idOf(a);
  const p = world.players[pid];
  if (dry || op !== 'ai' || !p?.id || p.dead || world.cfg.players[pid - 1].ai) {
    return null;
  }
  if (!b) {
    p.ai = null;
    p.aiLevel = null;
    return null;
  }
  const h =
    world.blds.find((t) => t.owner === pid && t.type === 'tc') ||
    world.blds.find((t) => t.owner === pid) ||
    world.units.find((t) => t.owner === pid);
  if (h && !p.ai) {
    p.aiLevel = 'normal';
    aiInit(p, h);
  }
  return null;
}
