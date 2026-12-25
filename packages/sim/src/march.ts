// How a group gets to where it is sent: it takes up its formation on the first steps and keeps it on the way.
import type { FormationId } from './data/ids.ts';
import { domainIndex } from './entities.ts';
import { hypot } from './exact.ts';
import { spreadOf } from './formation.ts';
import type { Slot } from './formation.ts';
import type { Progress } from './movement.ts';
import { go } from './movement.ts';
import type { DomainIndex } from './path.ts';
import { besides, isTaken } from './stand.ts';
import { DT } from './time.ts';
import type { MoveOrder, Spot, Unit } from './types.ts';
import type { World } from './world.ts';

/** Most tiles between two points of the way: short enough to look straight ahead instead of searching. */
const LEG = 12;
/** Tiles around the goal that are searched for places. */
const WIDEST = 40;
/** Slowest walk while others get to their places, as a share of the speed of the group. Then they wait there. */
const SLOWEST = 0.3;

/** Tiles one can walk to from a point without a long way round. */
class Ground {
  private readonly on: Uint8Array;
  private readonly W: number;
  private readonly X: number;
  private readonly Z: number;

  constructor(world: World, x: number, z: number, D: DomainIndex, team: number, R: number) {
    R = Math.min(WIDEST, Math.ceil(R));
    const W = (this.W = 2 * R + 1);
    this.X = (x | 0) - R;
    this.Z = (z | 0) - R;
    const far = (this.on = new Uint8Array(W * W));
    const queue = [R * W + R];
    far[queue[0]] = 1;
    for (let k = 0; k < queue.length; k++) {
      const i = queue[k];
      const a = i % W;
      const b = (i / W) | 0;
      if (far[i] > 200) {
        break;
      }
      for (const [p, q] of [
        [a - 1, b],
        [a + 1, b],
        [a, b - 1],
        [a, b + 1],
      ]) {
        if (p < 0 || q < 0 || p >= W || q >= W || far[q * W + p]) {
          continue;
        }
        if (!world.nav.pass(this.X + p, this.Z + q, D, team)) {
          continue;
        }
        const steps = far[i];
        // twice as far as straight across means that something is in between
        if (steps > (Math.abs(p - R) + Math.abs(q - R)) * 1.6 + 6) {
          continue;
        }
        far[q * W + p] = steps + 1;
        queue.push(q * W + p);
      }
    }
  }

  has(x: number, z: number): boolean {
    const a = (x | 0) - this.X;
    const b = (z | 0) - this.Z;
    return a >= 0 && b >= 0 && a < this.W && b < this.W && this.on[b * this.W + a] > 0;
  }

  /** The tile closest to a point that fits, looking outwards from it. */
  closest(x: number, z: number, fits: (x: number, z: number) => boolean): Spot | null {
    const { W } = this;
    const X = Math.max(0, Math.min(W - 1, (x | 0) - this.X));
    const Z = Math.max(0, Math.min(W - 1, (z | 0) - this.Z));
    let best: Spot | null = null;
    let bd = 1e9;
    const look = (a: number, b: number) => {
      if (a < 0 || b < 0 || a >= W || b >= W || !this.on[b * W + a]) {
        return;
      }
      const p = this.X + a + 0.5;
      const q = this.Z + b + 0.5;
      const d = hypot(p - x, q - z);
      if (d < bd && fits(p, q)) {
        bd = d;
        best = [p, q];
      }
    };
    look(X, Z);
    for (let r = 1; r < W && r <= bd + 1; r++) {
      for (let k = -r; k <= r; k++) {
        look(X + k, Z - r);
        look(X + k, Z + r);
        if (k > -r && k < r) {
          look(X - r, Z + k);
          look(X + r, Z + k);
        }
      }
    }
    return best;
  }
}

/**
 * Gives everybody a place of their own that can be stood on. Who would stand in a forest or across the river takes
 * the closest open ground instead, at the distance of the formation.
 */
export function settle(
  world: World,
  slots: readonly Slot[],
  x: number,
  z: number,
  D: DomainIndex,
  form: FormationId,
): Slot[] {
  const team = world.players[slots[0][0].owner].team;
  const R = Math.max(...slots.map(([, a, b]) => Math.max(Math.abs(a - x), Math.abs(b - z)))) + 6;
  const ground = new Ground(world, x, z, D, team, R);
  const taken: Slot[] = slots.filter(([, a, b]) => ground.has(a, b));
  const out = new Map<Unit, Slot>(taken.map((s) => [s[0], s]));
  for (const [u, a, b] of slots) {
    if (out.has(u)) {
      continue;
    }
    const fits = (k: number) => (p: number, q: number) =>
      taken.every(([v, c, d]) => {
        const room = form === 'stagger' ? spreadOf(Math.max(u.r, v.r)) * 0.9 : u.r + v.r + 0.05;
        return hypot(c - p, d - q) >= room * k;
      });
    const q =
      ground.closest(a, b, fits(1)) ?? ground.closest(a, b, fits(0.6)) ?? ([x, z] satisfies Spot);
    const s: Slot = [u, q[0], q[1]];
    taken.push(s);
    out.set(u, s);
  }
  return slots.map(([u]) => out.get(u) ?? [u, x, z]);
}

/** The way of one unit. It gets to its place in the formation at speed v0, and goes on after so many ticks. */
export interface Way {
  way: Spot[];
  v0?: number;
  wait?: number;
}

/**
 * The way for each unit of a group: one path for all of them, and everybody keeps the same distance to it. Where that
 * does not fit they close up.
 */
export function ways(
  world: World,
  slots: readonly Slot[],
  at: (u: Unit) => Spot,
  speed: number,
): Map<Unit, Way> {
  const out = new Map<Unit, Way>();
  const first = slots[0][0];
  const D = domainIndex(first.type);
  const team = world.players[first.owner].team;
  // whoever is far from the others comes after them
  const middle = (list: readonly Slot[]): Spot => {
    let x = 0;
    let z = 0;
    for (const [u] of list) {
      const [a, b] = at(u);
      x += a / list.length;
      z += b / list.length;
    }
    return [x, z];
  };
  const [mx, mz] = middle(slots);
  const near = slots.filter(([u]) => {
    const [a, b] = at(u);
    return hypot(a - mx, b - mz) < 9 + Math.sqrt(slots.length);
  });
  if (near.length < 2) {
    return out;
  }
  let [sx, sz] = middle(near);
  let gx = 0;
  let gz = 0;
  for (const [, x, z] of near) {
    gx += x / near.length;
    gz += z / near.length;
  }
  const rel = near.map(([, x, z]): Spot => [x - gx, z - gz]);
  const far = hypot(gx - sx, gz - sz);
  if (far < 4) {
    return out;
  }
  // they line up some steps ahead, far enough that nobody has to turn back for it
  let shuffle = 0;
  let front = 0;
  near.forEach(([u], i) => {
    const [a, b] = at(u);
    const dx = a - sx - rel[i][0];
    const dz = b - sz - rel[i][1];
    shuffle = Math.max(shuffle, hypot(dx, dz));
    front = Math.max(front, (dx * (gx - sx) + dz * (gz - sz)) / far);
  });
  const form = shuffle < 0.8 ? 0 : Math.max(1.5, Math.min(9, shuffle * 0.9), front + 1);
  if (far < form * 1.4 + 2.5) {
    return out; // too close to do more than walk there
  }
  let path: Spot[] = [[gx, gz]];
  if (D !== undefined) {
    const { nav } = world;
    if (!nav.pass(sx, sz, D, team)) {
      let bd = 1e9;
      const [mx, mz] = [sx, sz];
      for (const [u] of near) {
        const [a, b] = at(u);
        const d = hypot(a - mx, b - mz);
        if (d < bd && nav.pass(a, b, D, team)) {
          bd = d;
          [sx, sz] = [a, b];
        }
      }
    }
    if (!nav.pass(gx, gz, D, team)) {
      const [, x, z] = near.reduce((p, q) =>
        hypot(q[1] - gx, q[2] - gz) < hypot(p[1] - gx, p[2] - gz) ? q : p,
      );
      [gx, gz] = [x, z];
    }
    if (nav.clear(sx, sz, gx, gz, D, team)) {
      world.budget -= 20;
      path = [[gx, gz]];
    } else {
      path =
        nav.find(sx, sz, { x0: gx, z0: gz, x1: gx, z1: gz }, 0.72, D, team, world.limits.way) ?? [];
      world.budget -= nav.exp + 40;
      if (nav.partial || !path.length) {
        return out;
      }
    }
  }
  const points = pointsAlong([sx, sz], path, form);
  if (!points.length) {
    return out;
  }
  let longest = 0;
  const legs: number[] = [];
  near.forEach(([u], i) => {
    const way: Spot[] = [];
    let [px, pz] = at(u);
    for (const [cx, cz] of points) {
      let q: Spot = [cx, cz];
      for (const k of [1, 0.6, 0.3]) {
        const a = cx + rel[i][0] * k;
        const b = cz + rel[i][1] * k;
        if (a < 0.5 || b < 0.5 || a > world.N - 0.5 || b > world.N - 0.5) {
          continue;
        }
        if (
          D === undefined ||
          (world.nav.pass(a, b, D, team) && world.nav.clear(px, pz, a, b, D, team))
        ) {
          q = [a, b];
          break;
        }
      }
      way.push(q);
      [px, pz] = q;
    }
    const [a, b] = at(u);
    legs[i] = hypot(way[0][0] - a, way[0][1] - b);
    longest = Math.max(longest, legs[i] / Math.min(speed * 1.3, world.S(u).speed));
    out.set(u, { way });
  });
  const mean = legs.reduce((a, b) => a + b, 0) / legs.length / speed;
  /** Seconds until they are in formation. */
  const T = Math.max(0.1, Math.min(longest, mean * 1.6));
  if (form) {
    near.forEach(([u], i) => {
      const w = out.get(u);
      if (w) {
        w.v0 = Math.max(speed * SLOWEST, Math.min(world.S(u).speed, legs[i] / T));
        w.wait = Math.round((T * 1.08 + 0.4) / DT); // some get in each other's way
      }
    });
  }
  return out;
}

/** The point where the formation stands, then every corner of the path, with more in between on long stretches. */
function pointsAlong(start: Spot, path: readonly Spot[], form: number): Spot[] {
  const out: Spot[] = [];
  let [x, z] = start;
  let gone = 0;
  let next = form || LEG;
  for (const [i, [a, b]] of path.entries()) {
    const L = hypot(a - x, b - z);
    const from = gone;
    while (next < from + L - 0.5) {
      const k = (next - from) / L;
      out.push([x + (a - x) * k, z + (b - z) * k]);
      gone = next;
      next += LEG;
    }
    gone = from + L;
    if (gone > form + 1 && i < path.length - 1) {
      out.push([a, b]);
      next = gone + LEG;
    }
    [x, z] = [a, b];
  }
  // the last steps are to the unit's own place
  while (out.length > 1 && hypot(out[out.length - 1][0] - x, out[out.length - 1][1] - z) < 3) {
    out.pop();
  }
  return out;
}

/** Walks a unit on, along the way of its group and then to its own place. */
export function march(world: World, u: Unit, o: MoveOrder, reach: number): Progress {
  if (o.wait) {
    o.go = world.tick + o.wait;
    o.wait = undefined;
  }
  while (o.way?.length) {
    const [x, z] = o.way[0];
    const [a, b] = o.way[1] ?? [o.x, o.z];
    const forming = o.v0 !== undefined && world.tick < (o.go ?? 0);
    const passed = !forming && (u.x - x) * (a - x) + (u.z - z) * (b - z) > 0;
    // they take up their places from all sides, so those have to be exact
    const near = forming ? 0.12 : 0.4;
    if (!passed && hypot(u.x - x, u.z - z) >= near) {
      u.vcap = o.v0 ?? o.v ?? 0;
      if (!go(world, u, { x0: x, z0: z, x1: x, z1: z }, near)) {
        return 0;
      }
    }
    if (forming) {
      return 0; // the others are not there yet
    }
    o.way.shift();
    o.v0 = undefined;
    o.go = undefined;
    u.path = null;
    u.rp = 0;
    u.stuck = 0;
    u.sn = 0;
  }
  o.way = undefined;
  if (o.v !== undefined) {
    u.vcap = o.v;
  }
  if (
    o.t !== 'patrol' &&
    (world.tick + u.id) % 5 === 0 &&
    hypot(u.x - o.x, u.z - o.z) < 2.5 &&
    isTaken(world, u, o.x, o.z)
  ) {
    const q = besides(world, u, o.x, o.z);
    if (q) {
      [o.x, o.z] = q;
      u.path = null;
      u.rp = 0;
    }
  }
  return go(world, u, { x0: o.x, z0: o.z, x1: o.x, z1: o.z }, reach);
}

/** Where a unit will be when it has done what it was told so far. */
export function endOf(u: Unit): Spot {
  for (let i = u.q.length - 1; i >= -1; i--) {
    const o = i < 0 ? u.ord : u.q[i];
    if (o?.t === 'move' || o?.t === 'amove') {
      return [o.x, o.z];
    }
  }
  return [u.x, u.z];
}
