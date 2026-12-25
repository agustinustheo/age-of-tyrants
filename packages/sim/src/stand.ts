// Finding a free place to stand: around a building that is attacked, or beside a goal that is taken.
import type { UnitStats } from './data/types.ts';
import { UNITS } from './data/units.ts';
import { domainIndex, rectOf } from './entities.ts';
import { cos, hypot, sin } from './exact.ts';
import type { Progress } from './movement.ts';
import { go, goTo } from './movement.ts';
import { rectDist } from './path.ts';
import { forNear } from './space.ts';
import type { Building, Rect, Spot, Stand, Unit } from './types.ts';
import type { World } from './world.ts';

/** Ticks without a step after which a unit counts as standing. */
const AT_REST = 3;
/** Tiles before its range at which a unit chooses its place. */
const NEAR = 6;
/** Ticks between two looks for a better place. */
const LOOK = 20;
/** Tiles between two places that are tried, along the edge of what is attacked. */
const STEP = 0.3;
/** Largest radius that counts as a small unit. Larger ones make their way through a crowd of those. */
const SMALL = 0.5;

export const stands = (u: Unit): boolean => (u.still ?? 0) >= AT_REST;

/** What a unit fights at the moment, by id. */
export const targetOf = (u: Unit): number => (u.ord?.t === 'attack' ? u.ord.id : (u.tgt ?? 0));

/** Units that are on their way to a place of their own. */
const claimants = (world: World, u: Unit): Unit[] =>
  world.units.filter((v) => v !== u && !v.dead && v.spot && v.spot.id === targetOf(v));

/** How crowded a place is for u: 0 free, more for small ones it could push aside, Infinity when taken. */
function crowd(
  world: World,
  u: Unit,
  x: number,
  z: number,
  gap: number,
  claims: readonly Unit[],
  close = 0.95,
): number {
  const air = UNITS[u.type].domain === 'air';
  const pushes = u.r > SMALL;
  let n = 0;
  for (const v of claims) {
    const s = v.spot;
    if (s && hypot(s.x - x, s.z - z) < (u.r + v.r) * close + gap) {
      return Infinity;
    }
  }
  forNear(world, x, z, u.r + 1.3 + gap, (v) => {
    if (v === u || (UNITS[v.type].domain === 'air') !== air || !stands(v)) {
      return;
    }
    const D = hypot(v.x - x, v.z - z);
    if (pushes && v.r <= SMALL && v.owner && !world.foe(u.owner, v.owner)) {
      n += D < (u.r + v.r) * 0.8 ? 1 : 0;
    } else if (D < (u.r + v.r) * close + gap) {
      n = Infinity;
    }
  });
  return n;
}

/** Room it leaves beside it when it shoots, so that others get through. */
const gapOf = (d: UnitStats): number => (d.cat === 'siege' && d.range > 1.5 ? 0.35 : 0);

/** Calls f with points along the line that is d tiles outside a rectangle. */
function around(r: Rect, d: number, f: (x: number, z: number) => void): void {
  const w = r.x1 - r.x0;
  const h = r.z1 - r.z0;
  const nw = Math.max(1, Math.round(w / STEP));
  const nh = Math.max(1, Math.round(h / STEP));
  for (let i = 0; i <= nw; i++) {
    const x = r.x0 + (w * i) / nw;
    f(x, r.z0 - d);
    f(x, r.z1 + d);
  }
  for (let i = 0; i <= nh; i++) {
    const z = r.z0 + (h * i) / nh;
    f(r.x0 - d, z);
    f(r.x1 + d, z);
  }
  const quarter = Math.PI / 2;
  const na = Math.max(1, Math.round((quarter * d) / STEP));
  for (let i = 1; i < na; i++) {
    const a = (quarter * i) / na;
    const c = cos(a) * d;
    const s = sin(a) * d;
    f(r.x0 - c, r.z0 - s);
    f(r.x1 + c, r.z0 - s);
    f(r.x0 - c, r.z1 + s);
    f(r.x1 + c, r.z1 + s);
  }
}

/** The best place at one of these distances from a building, and how many points around it are open ground. */
function choose(
  world: World,
  u: Unit,
  rect: Rect,
  dists: readonly number[],
  gap: number,
  claims: readonly Unit[],
  close?: number,
): { spot: Spot | null; ground: number } {
  const D = domainIndex(u.type);
  const { nav } = world;
  const team = world.players[u.owner].team;
  const c = D === undefined ? 0 : nav.compAt(u.x, u.z, D);
  let ground = 0;
  let spot: Spot | null = null;
  let best = 1e9;
  for (const d of dists) {
    around(rect, d, (x, z) => {
      if (D !== undefined && (!nav.pass(x, z, D, team) || (c && nav.compAt(x, z, D) !== c))) {
        return;
      }
      ground++;
      let s = hypot(x - u.x, z - u.z);
      if (s >= best) {
        return;
      }
      s += crowd(world, u, x, z, gap, claims, close) * 0.7;
      if (s >= best) {
        return;
      }
      if (D !== undefined && !nav.clear(u.x, u.z, x, z, D, team)) {
        s += 5; // on the far side of a wall, most likely
        if (s >= best) {
          return;
        }
      }
      best = s;
      spot = [x, z];
    });
  }
  return { spot, ground };
}

/** Where u can strike t from, or else a place close behind to wait in. Null when there is no ground around it at all. */
function placeAt(
  world: World,
  u: Unit,
  d: UnitStats,
  t: Building,
  reach: number,
  waiting: boolean,
): Stand | null {
  const rect = rectOf(t);
  const gap = gapOf(d);
  const row = u.r * 2 + gap;
  const claims = claimants(world, u);
  const edge = reach - 0.15;
  const rows = [edge];
  if (d.range > 1.5) {
    for (let k = edge - row; rows.length < 4 && k > Math.max(d.minRange, u.r + 0.3); k -= row) {
      rows.push(k);
    }
  } else {
    rows.push(Math.min(edge, 0.5));
  }
  const at = choose(world, u, rect, rows, gap, claims);
  if (at.spot) {
    return { x: at.spot[0], z: at.spot[1], id: t.id };
  }
  if (d.range <= 1.5 && at.ground) {
    // the gaps between those who bite may add up to a place: they move up for one more
    const line = choose(world, u, rect, [edge], 0, claims, 0.6);
    const used = claims.reduce(
      (n, v) => n + (v.spot?.id === t.id && !v.spot.far ? v.r * 1.9 : 0),
      0,
    );
    if (line.spot && used + u.r * 1.9 < line.ground * STEP * 0.97) {
      return { x: line.spot[0], z: line.spot[1], id: t.id };
    }
  }
  if (!at.ground || !waiting) {
    return null;
  }
  for (let k = 1; k < 5; k++) {
    const { spot } = choose(world, u, rect, [edge + row * k + 0.4], gap, claims);
    if (spot) {
      return { x: spot[0], z: spot[1], id: t.id, far: 1 };
    }
  }
  return { x: u.x, z: u.z, id: t.id, far: 1 };
}

/**
 * Brings a unit to a place of its own around a building it attacks, so that many of them stand side by side and in rows
 * and do not queue for the nearest point. 1 when it can strike.
 */
export function takeStand(
  world: World,
  u: Unit,
  d: UnitStats,
  t: Building,
  reach: number,
): Progress {
  const near = rectDist(u.x, u.z, rectOf(t));
  let s = u.spot?.id === t.id ? u.spot : undefined;
  if (s?.at) {
    if (near <= reach) {
      // others may have pushed it a little: it stays where it is now
      s.x = u.x;
      s.z = u.z;
      return 1;
    }
    s = undefined;
  }
  const look = (world.tick + u.id) % LOOK === 0;
  if (!s) {
    if (near > reach + NEAR) {
      u.spot = undefined;
      const a = goTo(world, u, t, reach);
      return a < 0 && !u.part ? 0 : a;
    }
    if (near <= reach && crowd(world, u, u.x, u.z, 0, claimants(world, u)) === 0) {
      s = { x: u.x, z: u.z, id: t.id, at: 1 };
      u.path = null;
      u.spot = s;
      return 1;
    }
    s = placeAt(world, u, d, t, reach, true) ?? undefined;
    if (!s) {
      u.spot = undefined;
      return goTo(world, u, t, reach);
    }
    head(u, s);
  } else if (look) {
    const taken =
      !s.far && crowd(world, u, s.x, s.z, 0, claimants(world, u), 0.55) === Infinity && !stands(u);
    if (s.far || taken) {
      const better = placeAt(world, u, d, t, reach, taken);
      if (better) {
        s = better;
        head(u, s);
      }
    }
  }
  if (s.far && stands(u) && hypot(u.x - s.x, u.z - s.z) < 1) {
    return 0;
  }
  const a = go(world, u, { x0: s.x, z0: s.z, x1: s.x, z1: s.z }, 0.15);
  if (a > 0) {
    if (!s.far) {
      s.at = 1;
      return near <= reach ? 1 : 0;
    }
    return 0;
  }
  if (a < 0) {
    if (near <= reach) {
      // near enough, and there is no getting further
      u.spot = { x: u.x, z: u.z, id: t.id, at: 1 };
      return 1;
    }
    u.spot = undefined;
    return u.part ? -1 : 0;
  }
  return 0;
}

function head(u: Unit, s: Stand): void {
  u.spot = s;
  u.path = null;
  u.rp = 0;
  u.stuck = 0;
  u.sn = 0;
}

/** Whether somebody stands on the place u is going to. */
export function isTaken(world: World, u: Unit, x: number, z: number): boolean {
  const air = UNITS[u.type].domain === 'air';
  let taken = false;
  forNear(world, x, z, u.r + 1.3, (v) => {
    if (
      v !== u &&
      (UNITS[v.type].domain === 'air') === air &&
      UNITS[v.type].cat !== 'animal' &&
      stands(v) &&
      hypot(v.x - x, v.z - z) < (u.r + v.r) * 0.8
    ) {
      taken = true;
    }
  });
  return taken;
}

/** The free place closest to a point that is taken. */
export function besides(world: World, u: Unit, x: number, z: number): Spot | null {
  const D = domainIndex(u.type);
  const team = world.players[u.owner].team;
  let best: Spot | null = null;
  let bd = 1e9;
  const step = Math.max(0.25, u.r * 0.7);
  for (let r = u.r; r < 7 && !best; r += step) {
    const n = Math.max(6, Math.ceil((Math.PI * 2 * r) / step));
    for (let i = 0; i < n; i++) {
      const a = (Math.PI * 2 * i) / n;
      const p = x + sin(a) * r;
      const q = z + cos(a) * r;
      const d = hypot(p - u.x, q - u.z);
      if (
        d >= bd ||
        p < 0.5 ||
        q < 0.5 ||
        p > world.N - 0.5 ||
        q > world.N - 0.5 ||
        (D !== undefined &&
          (!world.nav.pass(p, q, D, team) || !world.nav.clear(x, z, p, q, D, team, 0))) ||
        crowd(world, u, p, q, 0, []) > 0
      ) {
        continue;
      }
      bd = d;
      best = [p, q];
    }
  }
  return best;
}
