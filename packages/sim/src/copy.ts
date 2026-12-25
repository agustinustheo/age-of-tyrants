// An exact copy of a battle, for someone who comes to watch. A save leaves out what makes it large and rounds a little,
// so whoever goes on from one has a slightly different battle. That is why all players load it together when one of
// them needs repair. A copy leaves nothing out: whoever goes on from it is in step at once, and nobody else has to do
// anything or even notices.
import { readSave } from './check-save.ts';
import { Nav } from './path.ts';
import { pack, restore, saveWorld, unpack } from './save.ts';
import { rebuildGrid } from './space.ts';
import type { Runs, SavedWorld, Spot } from './types.ts';
import type { World } from './world.ts';

/** A saved battle with exact numbers, and what a save leaves out. Plain data, so it can become text. */
export interface WorldCopy extends SavedWorld {
  more: {
    /** Paths of units, by id. */
    paths: [unit: number, path: Spot[]][];
    /** Those who work on a resource now, and when they last did. */
    work: [resource: number, wk: number, wk2: number | null, wt: number | null][];
    /** What each player sees at the moment. */
    vis: Runs[];
    /** The regions one can walk through as they were last worked out, while they are out of date. */
    comp?: number[][];
  };
}

/** The same as pack for any whole numbers: value and length of each run. */
function runs(a: Int32Array): number[] {
  const o: number[] = [];
  let from = 0;
  for (let i = 1; i <= a.length; i++) {
    if (i === a.length || a[i] !== a[from]) {
      o.push(a[from], i - from);
      from = i;
    }
  }
  return o;
}

export function copyWorld(world: World): WorldCopy {
  const { nav, ress, units } = world;
  return {
    ...saveWorld(world),
    // someone may fall between two ticks, and is taken away on the next
    units: units.map(({ path: _, ...rest }) => rest),
    ress: ress.map((r) => [
      r.id,
      r.type,
      r.x,
      r.z,
      r.amt,
      r.max,
      r.a,
      r.dir,
      +r.v.toFixed(2), // it only picks the picture
    ]),
    more: {
      paths: units.flatMap((u) => (u.path ? [[u.id, u.path]] : [])),
      work: ress.flatMap((r) =>
        r.wk || r.wt !== undefined ? [[r.id, r.wk, r.wk2 ?? null, r.wt ?? null]] : [],
      ),
      vis: world.players.map((p) => (p.id ? pack(p.vis) : [])),
      ...(nav.dirty && { comp: nav.comp.map(runs) }),
    },
  };
}

/** Puts a copy in the place of the battle in this world, which has the same config. */
export function pasteWorld(world: World, copy: WorldCopy): void {
  const { more } = copy;
  world.nav = new Nav(world.N, world.map.ter);
  world.occ.fill(0);
  world.ents = new Map();
  world.units = [];
  world.blds = [];
  world.ress = [];
  world.budget = 0;
  restore(world, copy);
  for (const u of world.units) {
    if (u.dead) {
      world.ents.delete(u.id);
    }
    u.px = u.x;
    u.pz = u.z;
  }
  for (const [id, path] of more.paths) {
    const u = world.units.find((v) => v.id === id);
    if (u) {
      u.path = path;
    }
  }
  for (const [id, wk, wk2, wt] of more.work) {
    const r = world.get(id);
    if (r?.k === 'r') {
      Object.assign(r, { wk, wk2: wk2 ?? undefined, wt: wt ?? undefined });
    }
  }
  for (const p of world.players) {
    if (p.id) {
      p.vis = unpack(more.vis[p.id], world.N * world.N);
    }
  }
  world.nav.regions();
  if (more.comp) {
    oldRegions(world.nav, more.comp);
  }
  rebuildGrid(world);
}

/** Puts back regions that were already out of date. The next look at the map works them out again. */
function oldRegions(nav: Nav, comp: readonly number[][]): void {
  comp.forEach((o, d) => {
    const size = [0];
    let i = 0;
    for (let k = 0; k < o.length; k += 2) {
      const [c, n] = [o[k], o[k + 1]];
      nav.comp[d].fill(c, i, i + n);
      size[c] = (size[c] ?? 0) + (c ? n : 0);
      i += n;
    }
    nav.size[d] = size;
  });
  nav.dirty = true;
}

const isWhole = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0;

/** A copy that came from another computer, or null when it is not one. `world` is the battle it is for. */
export function readCopy(v: unknown, world: World): WorldCopy | null {
  const s = readSave(v);
  if (
    typeof s === 'string' ||
    s.cfg.size !== world.N ||
    s.players.length !== world.players.length
  ) {
    return null;
  }
  const { more } = s as Partial<WorldCopy>;
  const tiles = world.N * world.N;
  const lists = (x: unknown): x is unknown[][] => Array.isArray(x) && x.every(Array.isArray);
  const fills = (o: unknown[], step: number) => {
    let n = 0;
    for (let i = step - 1; i < o.length; i += step) {
      n += Number(o[i]);
    }
    return o.every(isWhole) && n === tiles;
  };
  return typeof more === 'object' &&
    lists(more.paths) &&
    more.paths.every(
      ([id, path]) =>
        isWhole(id) &&
        lists(path) &&
        path.every((p) => p.length === 2 && p.every((n) => Number.isFinite(n))),
    ) &&
    lists(more.work) &&
    lists(more.vis) &&
    more.vis.length === world.players.length &&
    more.vis.slice(1).every((o) => fills(o.slice(1), 1)) &&
    (more.comp === undefined ||
      (lists(more.comp) && more.comp.length === 3 && more.comp.every((o) => fills(o, 2))))
    ? (s as WorldCopy)
    : null;
}
