// Saving, loading and comparing battles.
import type { LandRules } from './data/land.ts';
import { UNITS } from './data/units.ts';
import { addRes, buildingShape, markFootprint, unitShape } from './entities.ts';
import { Finds } from './finds.ts';
import { Nav } from './path.ts';
import { updateSight } from './sight.ts';
import { rebuildGrid } from './space.ts';
import { computeStats } from './stats.ts';
import type { Runs, SavedWorld } from './types.ts';
import type { World } from './world.ts';

/**
 * The newest format. Raise it when an older version of the game could not open what saveWorld makes.
 * Which one a battle gets depends on the rules its land was laid out by (`cfg.land`), so that every version opens as many
 * as it can: 2 for the first rules, 3 for rules 2, 4 for those with fish along the shores, and 5 for the
 * vast land.
 */
export const SAVE_FORMAT = 5;

const formatOf = (land: LandRules | undefined): number =>
  !land ? 2 : land === 2 ? 3 : land < 5 ? 4 : 5;

/** The two halves of a number, for the checksum. */
const DOUBLE = new Float64Array(1);
const WORDS = new Uint32Array(DOUBLE.buffer);

/** Squeezes a map of zeros and ones into the lengths of its runs. */
export function pack(a: Uint8Array): Runs {
  let c = a[0];
  let n = 0;
  const o = [c];
  for (let i = 0, len = a.length; i < len; i++) {
    const v = a[i];
    if (v === c) {
      n++;
    } else {
      o.push(n);
      c = v;
      n = 1;
    }
  }
  o.push(n);
  return o;
}

export function unpack(o: Runs, size: number): Uint8Array<ArrayBuffer> {
  const a = new Uint8Array(size);
  let c = o[0];
  let i = 0;
  for (let k = 1; k < o.length; k++) {
    a.fill(c, i, i + o[k]);
    i += o[k];
    c ^= 1;
  }
  return a;
}

export function strip<T extends object>(o: T): T {
  const out: Record<string, unknown> = {};
  for (const k in o) {
    if (!Object.hasOwn(o, k) || k === 'path' || k === '_s' || k === '_t') {
      continue;
    }
    const v = (o as Record<string, unknown>)[k];
    if (v !== undefined) {
      out[k] = v;
    }
  }
  return out as T;
}

const fix2 = (x: number): number => (x * 2 === ((x * 2) | 0) ? x : +x.toFixed(2));

export function packWorld(world: World, exact: boolean): SavedWorld {
  const units = [];
  for (let i = 0; i < world.units.length; i++) {
    const u = world.units[i];
    if (exact || !u.dead) {
      units.push(strip(u));
    }
  }
  return {
    v: formatOf(world.cfg.land),
    cfg: world.cfg,
    tick: world.tick,
    time: world.time,
    nid: world.nid,
    rng: world.R.at(),
    over: world.over,
    hold: world.hold,
    ...(world.standoff && { standoff: world.standoff }),
    remap: [...world.remap],
    projs: world.projs,
    units,
    blds: world.blds.map(strip),
    ress: world.ress.map((e) => [
      e.id,
      e.type,
      exact ? e.x : fix2(e.x),
      exact ? e.z : fix2(e.z),
      exact ? e.amt : Math.round(e.amt),
      e.max,
      e.a,
      e.dir,
      +e.v.toFixed(2),
    ]),
    players: world.players.map((p) => ({
      res: p.res,
      age: p.age,
      techs: [...p.techs],
      stat: p.stat,
      market: p.market,
      dead: p.dead,
      ai: p.ai,
      lv: p.aiLevel || null,
      pop: p.pop,
      cap: p.cap,
      alarm: p.alarm,
      ...(p.called !== undefined && { called: p.called }),
      ...(p.struck && { struck: p.struck }),
      plan: p.plan,
      exp: p.exp ? pack(p.exp) : null,
    })),
  };
}

export function saveWorld(world: World): SavedWorld {
  return packWorld(world, false);
}

export function restore(world: World, s: SavedWorld): void {
  world.tick = s.tick;
  world.time = s.time;
  world.hold = s.hold;
  world.standoff = s.standoff ?? 0;
  world.over = s.over || null;
  world.remap = new Map(s.remap || []);
  world.projs = s.projs || [];
  s.players.forEach((q, i) => {
    const p = world.players[i];
    Object.assign(p, {
      res: q.res,
      age: q.age,
      techs: new Set(q.techs),
      stat: q.stat,
      market: q.market,
      dead: q.dead,
      ai: q.ai,
      called: q.called,
      struck: q.struck,
      plan: q.plan,
    });
    if ('lv' in q) {
      Object.assign(p, { aiLevel: q.lv, pop: q.pop, cap: q.cap, alarm: q.alarm });
    }
    if (q.exp) {
      p.exp = unpack(q.exp, world.N * world.N);
    }
    if (i) {
      computeStats(world, p);
    }
  });
  for (const [id, type, x, z, amt, max, a, dir, v] of s.ress) {
    world.nid = id;
    const r = addRes(world, type, x | 0, z | 0, amt, x, z);
    r.max = max;
    r.a = a ?? undefined;
    r.dir = dir ?? undefined;
    r.v = v;
    if (a) {
      r.r = UNITS[a].r;
    }
  }
  for (const saved of s.blds) {
    const b = buildingShape(world, saved);
    if (s.v < 2 && b.known) {
      b.known = 2;
    }
    world.ents.set(b.id, b);
    world.blds.push(b);
    markFootprint(world, b, true);
  }
  world.bVer++;
  for (const saved of s.units) {
    const u = unitShape(world, saved);
    world.ents.set(u.id, u);
    world.units.push(u);
  }
  world.nid = s.nid;
  if (s.rng !== undefined) {
    world.R.at(s.rng);
  }
}

// In a network match everyone does this on the same tick, so whoever had
// drifted or dropped out is back in step with the rest.
export function reloadWorld(world: World, s: SavedWorld): void {
  world.nav = new Nav(world.N, world.map.ter);
  world.occ.fill(0);
  world.ents.clear();
  world.units = [];
  world.blds = [];
  world.ress = [];
  world.finds = new Finds(world.N);
  world.budget = 0;
  restore(world, s);
  world.nav.regions();
  rebuildGrid(world);
  for (const p of world.players) {
    if (p.id) {
      updateSight(world, p);
    }
  }
}

// a number that differs as soon as two copies of a match do
export function checksum(world: World): number {
  let h = world.tick ^ Math.imul(world.nid, 31);
  const add = (v: number) => {
    DOUBLE[0] = v;
    h = Math.imul(h ^ WORDS[0], 0x01000193);
    h = Math.imul(h ^ WORDS[1], 0x01000193) ^ (h >>> 15);
  };
  for (const u of world.units) {
    add(u.id);
    add(u.x);
    add(u.z);
    add(u.hp);
  }
  for (const b of world.blds) {
    add(b.id);
    add(b.hp);
    add(b.prog);
  }
  for (const p of world.players) {
    if (p.id) {
      for (const k of ['f', 'w', 'g', 's'] as const) {
        add(p.res[k]);
      }
    }
  }
  add(world.ress.length);
  add(world.R.at());
  return h >>> 0;
}
