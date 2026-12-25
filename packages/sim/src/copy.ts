// An exact copy of a battle, for someone who comes to watch. A save leaves out what makes it large and rounds a little,
// so whoever goes on from one has a slightly different battle. That is why all players load it together when one of
// them needs repair. A copy leaves nothing out: whoever goes on from it is in step at once, and nobody else has to do
// anything or even notices.
import { readSave } from './check-save.ts';
import { Finds } from './finds.ts';
import { Nav } from './path.ts';
import { pack, restore, saveWorld, unpack } from './save.ts';
import { rebuildGrid } from './space.ts';
import type { Runs, SavedWorld, Spot } from './types.ts';
import type { FieldCopy } from './ways.ts';
import { Field, freshFields, STEPS_OF_A_FIELD } from './ways.ts';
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
    /** What nav.shut is. */
    shut: number;
    /** The numbers of the regions one can walk through, in the order they are found when looking anew. */
    names: number[][];
    /** While the regions are out of date: how they were last worked out, and what changed since. */
    old?: { comp: number[][]; changed: boolean; opened: number[] };
    /** Ways that many share. */
    fields: FieldCopy[];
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

/** The numbers of the regions, each where it first comes. */
function namesOf(comp: Int32Array): number[] {
  const seen = new Set<number>();
  let last = 0;
  for (const c of comp) {
    if (c && c !== last) {
      seen.add(c);
      last = c;
    }
  }
  return [...seen];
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
      shut: nav.shut,
      names: nav.dirty ? [[], [], []] : nav.comp.map(namesOf),
      ...(nav.dirty && {
        old: { comp: nav.comp.map(runs), changed: nav.changed, opened: [...nav.opened] },
      }),
      fields: freshFields(nav, world.tick).map((f) => f.copy()),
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
  world.finds = new Finds(world.N);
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
  const { nav } = world;
  nav.regions();
  if (more.old) {
    oldRegions(nav, more.old);
  } else {
    more.names.forEach((names, d) => {
      nameRegions(nav, d, names);
    });
  }
  nav.shut = more.shut;
  nav.fields = more.fields.map((c) => Field.from(nav, c));
  rebuildGrid(world);
}

/** Gives new regions the numbers they had. Those that were joined to others tile by tile have another order. */
function nameRegions(nav: Nav, d: number, names: readonly number[]): void {
  const now = nav.size[d];
  if (names.length !== now.length - 1 || names.every((c, k) => c === k + 1)) {
    return;
  }
  const comp = nav.comp[d];
  const size = [...now];
  names.forEach((c, k) => {
    size[c] = now[k + 1];
  });
  nav.size[d] = size;
  for (let i = 0; i < comp.length; i++) {
    comp[i] = comp[i] && names[comp[i] - 1];
  }
}

/** Puts back regions that were already out of date. The next look at the map works them out again. */
function oldRegions(
  nav: Nav,
  { comp, changed, opened }: NonNullable<WorldCopy['more']['old']>,
): void {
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
  nav.changed = changed;
  nav.opened = [...opened];
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
const isWhole = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0;

/** A copy that came from another computer, or null when it is not one. `world` is the battle it is for. */
export function readCopy(v: unknown, world: World): WorldCopy | null {
  if (!isRecord(v)) {
    return null;
  }
  // the page writes nothing of `more` into its HTML, so it may have long texts
  const { more: extra, ...save } = v;
  const s = readSave(save);
  if (
    typeof s === 'string' ||
    s.cfg.size !== world.N ||
    s.players.length !== world.players.length
  ) {
    return null;
  }
  const more = extra as Partial<WorldCopy['more']> | undefined;
  const tiles = world.N * world.N;
  const lists = (x: unknown): x is unknown[][] => Array.isArray(x) && x.every(Array.isArray);
  const fills = (o: unknown[], step: number) => {
    let n = 0;
    for (let i = step - 1; i < o.length; i += step) {
      n += Number(o[i]);
    }
    return o.every(isWhole) && n === tiles;
  };
  const areTiles = (o: unknown): o is number[] =>
    Array.isArray(o) && o.every((i) => isWhole(i) && i < tiles);
  return isRecord(more) &&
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
    isWhole(more.shut) &&
    lists(more.names) &&
    more.names.length === 3 &&
    more.names.every((o) => o.every((c) => isWhole(c) && c > 0 && c <= o.length)) &&
    (more.old === undefined ||
      (isRecord(more.old) &&
        lists(more.old.comp) &&
        more.old.comp.length === 3 &&
        more.old.comp.every((o) => fills(o, 2)) &&
        typeof more.old.changed === 'boolean' &&
        areTiles(more.old.opened))) &&
    Array.isArray(more.fields) &&
    more.fields.every(
      (f: unknown) =>
        isRecord(f) &&
        areTiles([f.goal]) &&
        [0, 1, 2].includes(f.dom as number) &&
        [f.team, f.born].every(Number.isInteger) &&
        [f.shut, f.level].every(isWhole) &&
        lists(f.rows) &&
        f.rows.length === 8 &&
        f.rows.every(areTiles) &&
        typeof f.steps === 'string' &&
        f.steps.length === tiles &&
        STEPS_OF_A_FIELD.test(f.steps),
    )
    ? (v as unknown as WorldCopy)
    : null;
}
