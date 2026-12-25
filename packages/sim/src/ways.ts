// Long ways over vast land. Looking for a way around a lake can mean looking at every tile of the map, and a whole army
// asks for the same one. So the first who asks spreads a field of distances from the goal, a part of it in each tick, and
// all who follow walk down that field. Short ways, and all ways on smaller land, are searched for one by one.
import { hypot } from './exact.ts';
import type { DomainIndex, Nav } from './path.ts';
import { rectDist } from './path.ts';
import type { Rect, Spot, Unit } from './types.ts';
import type { World } from './world.ts';

/** Tiles a search for one unit may look at before it needs a field, and the last piece of a way along one. */
const ALONE = 2500;
/** Tiles between two goals that share a field, and tiles before the goal at which everyone goes their own way. */
const SHARED = 6;
const SPREAD = 9;
/** Ticks a field lives. After something has been built it may lead into a wall, but not for long. */
const FRESH = 60;
const OLD = 600;
/** Fields kept. */
const KEPT = 6;
/** Steps cost 5 straight and 7 aslant, which is close to the square root of two. */
const STRAIGHT = 5;
const ASLANT = 7;

const STEPS: readonly (readonly [dx: number, dz: number, cost: number])[] = [
  [1, 0, STRAIGHT],
  [-1, 0, STRAIGHT],
  [0, 1, STRAIGHT],
  [0, -1, STRAIGHT],
  [1, 1, ASLANT],
  [1, -1, ASLANT],
  [-1, 1, ASLANT],
  [-1, -1, ASLANT],
];

/** A field as plain data. What the ways cost follows from where they lead. */
export interface FieldCopy {
  goal: number;
  dom: DomainIndex;
  team: number;
  born: number;
  shut: number;
  level: number;
  rows: number[][];
  /** For every tile the number of the step that leads to it, or NOWAY. */
  steps: string;
}
const NOWAY = String(STEPS.length);
export const STEPS_OF_A_FIELD = new RegExp(`^[0-${NOWAY}]*$`);

/** Distances to one goal, as far as anyone has needed them. */
export class Field {
  readonly goal: number;
  readonly dom: DomainIndex;
  readonly team: number;
  readonly born: number;
  /** What nav.shut was. */
  readonly shut: number;
  private readonly nav: Nav;
  private readonly cost: Int32Array;
  /** The next tile on the way to the goal. */
  private readonly next: Int32Array;
  private readonly done: Uint8Array;
  /** Tiles to look at by what they cost, going around: no step costs more than the last one here. */
  private readonly rows: number[][] = Array.from({ length: ASLANT + 1 }, () => []);
  private level = 0;
  private waiting = 1;

  constructor(
    nav: Nav,
    goal: number,
    dom: DomainIndex,
    team: number,
    born: number,
    shut = nav.shut,
  ) {
    const S = nav.N * nav.N;
    this.nav = nav;
    this.goal = goal;
    this.dom = dom;
    this.team = team;
    this.born = born;
    this.shut = shut;
    this.cost = new Int32Array(S).fill(1e9);
    this.next = new Int32Array(S).fill(-1);
    this.done = new Uint8Array(S);
    this.cost[goal] = 0;
    this.rows[0].push(goal);
  }

  copy(): FieldCopy {
    const { nav, goal, dom, team, born, shut, level, next } = this;
    const names = new Map(STEPS.map(([a, b], k) => [b * nav.N + a, String(k)]));
    let steps = '';
    for (let j = 0; j < next.length; j++) {
      steps += next[j] < 0 ? NOWAY : names.get(j - next[j]);
    }
    return { goal, dom, team, born, shut, level, rows: this.rows.map((r) => [...r]), steps };
  }

  /** The field that a copy was taken from. */
  static from(nav: Nav, c: FieldCopy): Field {
    const f = new Field(nav, c.goal, c.dom, c.team, c.born, c.shut);
    const { cost, next, done, rows } = f;
    f.level = c.level;
    f.waiting = 0;
    rows.forEach((r, k) => {
      r.splice(0, r.length, ...c.rows[k]);
      f.waiting += r.length;
    });
    const by = STEPS.map(([a, b]) => b * nav.N + a);
    const S = next.length;
    for (let j = 0; j < S; j++) {
      const i = c.steps[j] === NOWAY ? -1 : j - by[Number(c.steps[j])];
      next[j] = i < S ? i : -1;
    }
    // back along each way to where the cost is known, and forth again
    const way: number[] = [];
    for (let j = 0; j < S; j++) {
      for (let i = j; next[i] >= 0 && cost[i] === 1e9 && way.length < S; i = next[i]) {
        way.push(i);
      }
      for (let i = way.pop(); i !== undefined; i = way.pop()) {
        if (cost[next[i]] < 1e9) {
          cost[i] = cost[next[i]] + STEPS[Number(c.steps[i])][2];
        } else {
          next[i] = -1; // it goes around in a circle, which no real field does
        }
      }
    }
    const last = new Set(rows[c.level % rows.length]);
    for (let j = 0; j < S; j++) {
      done[j] = +(cost[j] < c.level || (cost[j] === c.level && !last.has(j)));
    }
    return f;
  }

  /** Whether the way from tile s is known, or that there is none. */
  knows(s: number): boolean {
    return !!this.done[s] || !this.waiting;
  }

  leadsFrom(s: number): boolean {
    return !!this.done[s];
  }

  /** Looks at up to `most` more tiles, until the way from s is known. Returns how many it was. */
  spread(s: number, most: number): number {
    const { nav, dom, team, cost, next, done, rows } = this;
    const { N } = nav;
    let n = 0;
    while (n < most && !this.knows(s)) {
      const i = rows[this.level % rows.length].pop();
      if (i === undefined) {
        this.level++;
        continue;
      }
      this.waiting--;
      if (done[i]) {
        continue;
      }
      done[i] = 1;
      n++;
      const x = i % N;
      const z = (i / N) | 0;
      for (const [a, b, c] of STEPS) {
        const u = x + a;
        const v = z + b;
        if (u < 0 || v < 0 || u >= N || v >= N) {
          continue;
        }
        const j = v * N + u;
        const far = this.level + c;
        if (far >= cost[j] || !nav.passI(j, dom, team)) {
          continue;
        }
        if (
          c === ASLANT &&
          (!nav.passI(z * N + u, dom, team) || !nav.passI(v * N + x, dom, team))
        ) {
          continue;
        }
        cost[j] = far;
        next[j] = i;
        rows[far % rows.length].push(j);
        this.waiting++;
      }
    }
    return n;
  }

  /** The tiles from s to where everyone goes their own way. */
  walk(s: number): Spot[] {
    const { N } = this.nav;
    const out: Spot[] = [];
    for (let i = s; i >= 0 && this.cost[i] > SPREAD * STRAIGHT;) {
      i = this.next[i];
      out.push([(i % N) + 0.5, ((i / N) | 0) + 0.5]);
    }
    return out;
  }
}

/**
 * A way for u until within `reach` of rect, as Nav.find gives it, or 'wait' when this tick has no time left for it.
 * nav.exp and nav.partial say how much it took and whether it falls short.
 */
export function findWay(
  world: World,
  u: Unit,
  rect: Rect,
  reach: number,
  dom: DomainIndex,
  team: number,
): Spot[] | null | 'wait' {
  const { nav, limits } = world;
  if (!limits.vast) {
    return nav.find(u.x, u.z, rect, reach, dom, team, limits.way);
  }
  let field = known(world, rect, dom, team);
  let spent = 0;
  if (!field) {
    const way = nav.find(u.x, u.z, rect, reach, dom, team, ALONE);
    if (!nav.partial || nav.exp <= ALONE) {
      return way;
    }
    spent = nav.exp;
    const goal = standBeside(nav, u, rect, reach, dom, team);
    if (goal < 0) {
      return way;
    }
    field = new Field(nav, goal, dom, team, world.tick);
    nav.fields.unshift(field);
    nav.fields.length = Math.min(nav.fields.length, KEPT);
  }
  const { N } = nav;
  const at = nav.pass(u.x, u.z, dom, team) ? [u.x, u.z] : nav.nearest(u.x, u.z, dom, 0, team, 8);
  if (!at) {
    return null;
  }
  const s = (at[1] | 0) * N + (at[0] | 0);
  spent += field.spread(s, Math.max(0, world.budget - spent));
  if (!field.knows(s)) {
    nav.exp = spent;
    return 'wait';
  }
  if (!field.leadsFrom(s)) {
    // shut in, for one behind the gate of an enemy: as close as it gets
    const way = nav.find(u.x, u.z, rect, reach, dom, team, ALONE);
    nav.exp += spent;
    return way;
  }
  const way = field.walk(s);
  const [x, z] = way.at(-1) ?? at;
  const last = nav.find(x, z, rect, reach, dom, team, ALONE) ?? [];
  nav.exp += spent;
  return nav.pull(u.x, u.z, [...way, ...last], dom, team);
}

/** The fields that are not too old. */
export const freshFields = (nav: Nav, tick: number): Field[] =>
  nav.fields.filter((f) => tick - f.born < (f.shut === nav.shut ? OLD : FRESH));

/** A field that leads to about the same place. */
function known(world: World, r: Rect, dom: DomainIndex, team: number): Field | undefined {
  const { nav, tick } = world;
  const x = (r.x0 + r.x1) / 2;
  const z = (r.z0 + r.z1) / 2;
  const c = nav.compAt(x, z, dom);
  nav.fields = freshFields(nav, tick);
  return nav.fields.find((f) => {
    const a = (f.goal % nav.N) + 0.5;
    const b = ((f.goal / nav.N) | 0) + 0.5;
    return (
      f.dom === dom &&
      f.team === team &&
      hypot(a - x, b - z) <= SHARED &&
      // on the same side of the water. In the middle of a building there is no side
      (!c || c === nav.compAt(a, b, dom))
    );
  });
}

/** A tile within reach of rect in the land that u is in, or -1. */
function standBeside(
  nav: Nav,
  u: Unit,
  r: Rect,
  reach: number,
  dom: DomainIndex,
  team: number,
): number {
  const c = nav.compAt(u.x, u.z, dom);
  let best = -1;
  let d = 1e9;
  for (let z = Math.floor(r.z0 - reach); z <= r.z1 + reach; z++) {
    for (let x = Math.floor(r.x0 - reach); x <= r.x1 + reach; x++) {
      const off = rectDist(x + 0.5, z + 0.5, r);
      const far = hypot(x + 0.5 - u.x, z + 0.5 - u.z);
      if (off <= reach && far < d && nav.pass(x, z, dom, team) && nav.compAt(x, z, dom) === c) {
        d = far;
        best = z * nav.N + x;
      }
    }
  }
  return best;
}
