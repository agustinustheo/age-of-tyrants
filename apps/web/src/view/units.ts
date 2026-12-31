// Units: where they are between two ticks, which way they face, and which picture shows what they do.
import type { UnitModel } from '@tyrants/models';
import { SIZE, STRIKE, U as UNI } from '@tyrants/models';
import type { GatherType, ResourceKey, Unit, UnitId, World } from '@tyrants/sim';
import { UNITS, WATER_Y } from '@tyrants/sim';
import { rgbOf } from './projection.ts';
import { ATK, F, PER, WALK } from './sprites/frames.ts';
import type { View } from './view.ts';
import { lookOf } from './stages.ts';
import { modelFor } from './women.ts';

/** Height of flyers. */
export const FLY = 3.2;
/** An eighth of a turn. */
export const D4 = Math.PI / 4;
/** One of the 8 directions a sprite has. */
export const facing = (dir: number): number => ((Math.round(dir / D4) % 8) + 8) % 8;

/** How the picture of one unit moves on from frame to frame. */
export interface Stride {
  /** Place in the walk. */
  ph: number;
  /** Direction, -1 at first. */
  k: number;
  /** Height, which follows the ground a little late. */
  y: number | null;
  /** Its own rhythm. */
  n: number;
  /** How much it moves, 0 to 1. */
  mv: number;
  /** The spear is in the water. */
  wet: boolean;
  /** When it was last seen to exist. */
  seen: number;
}

// hip heights: how far one walk cycle carries each creature
const HIP: Partial<Record<UnitId, number>> = {
  breacher: 0.7,
  spinethrower: 0.72,
  powderback: 0.6,
  siegeWarden: 1.9,
  marshRanger: 0.5,
};
const RIDERS: Partial<Record<string, number>> = SIZE;
/** How long a unit's legs are, for the pace of its stride. */
const hip = (t: UnitId): number =>
  HIP[t] || (UNITS[t].domain !== 'water' ? RIDERS[t] : undefined) || 0.38;

/** Villagers on the way home with a load, by where it came from. */
const LOAD: Record<GatherType | ResourceKey, UnitModel> = {
  berry: 'haulBerries',
  farm: 'haulGrain',
  carcass: 'haulMeat',
  fish: 'haulFish',
  f: 'haulBerries',
  w: 'haulWood',
  g: 'haulGold',
  s: 'haulStone',
  tree: 'haulWood',
  gold: 'haulGold',
  stone: 'haulStone',
};
/** The tools of a villager, as the variants of its model. */
const TOOL: Partial<Record<GatherType, number>> = {
  tree: 1,
  gold: 2,
  stone: 2,
  berry: 4,
  farm: 4,
  carcass: 5,
};

export function unitY(w: World, u: Unit, x: number, z: number): number {
  const d = UNITS[u.type];
  const h = w.height(x, z);
  return d.domain === 'air'
    ? Math.max(h, 0) + FLY
    : d.domain === 'water'
      ? WATER_Y
      : d.domain === 'amph' && h < -0.45
        ? WATER_Y - 0.22 * (d.r / 0.7)
        : h;
}

function toolOf(u: Unit): number {
  if (u.relic) {
    return 6;
  }
  const o = u.ord;
  if (u.type !== 'villager' || !o) {
    return 0;
  }
  return o.t === 'build' || o.t === 'repair'
    ? 3
    : o.t === 'gather'
      ? TOOL[o.res] || 0
      : o.t === 'attack'
        ? 5
        : 0;
}

/** The load a villager carries home, or null. */
function loadOf(u: Unit): UnitModel | null {
  const o = u.ord;
  const { carry } = u;
  if (u.type !== 'villager' || !carry || carry.n < 1 || u.sw >= 0) {
    return null;
  }
  const home =
    !o ||
    (o.t === 'gather' && o.ph === 'drop') ||
    o.t === 'move' ||
    o.t === 'deposit' ||
    o.t === 'garrison';
  return home ? (carry.r && LOAD[carry.r]) || LOAD[carry.k] : null;
}

/** Spears fish from the shore, or is on the way to it. */
const fishes = (u: Unit): boolean =>
  u.type === 'villager' && !u.relic && u.ord?.t === 'gather' && u.ord.res === 'fish';

/** The picture of the thrust in which the spear goes into the water. */
const WET = F.atk + 2;
/** How long that is after the swing begins, in seconds of the battle. */
export const STRIKES_AFTER = (2 / ATK) * 0.75;
/** A splash where the spear in the picture meets the water. The deeper they stand, the closer it is. */
function splash(v: View, x: number, y: number, z: number, k: number): void {
  const { hand, tip } = STRIKE;
  const t = Math.max(0.3, Math.min(1, (hand[1] - (WATER_Y - y)) / (hand[1] - tip[1])));
  const side = hand[0] + (tip[0] - hand[0]) * t;
  const ahead = hand[2] + (tip[2] - hand[2]) * t;
  const s = Math.sin(k * D4);
  const c = Math.cos(k * D4);
  v.fx.splash(x + side * c + ahead * s, WATER_Y, z - side * s + ahead * c);
}

export function drawUnits(
  v: View,
  w: World,
  sel: ReadonlySet<number>,
  alpha: number,
  dt: number,
  speed: number,
): void {
  const { me } = v;
  const P = w.players;
  const t = UNI.uTime.value;
  const live = v.strides;
  for (const u of w.units) {
    if (u.inside || u.dead) {
      continue;
    }
    const x = u.px + (u.x - u.px) * alpha;
    const z = u.pz + (u.z - u.pz) * alpha;
    const d = UNITS[u.type];
    const air = d.domain === 'air';
    const sea = d.domain === 'water';
    let s = live.get(u.id);
    if (!s) {
      live.set(
        u.id,
        (s = {
          ph: Math.random() * 6,
          k: -1,
          y: null,
          n: Math.random() * 10,
          mv: 0,
          wet: false,
          seen: t,
        }),
      );
    }
    s.seen = t;
    const sp = u.mv ? Math.hypot(u.x - u.px, u.z - u.pz) / 0.05 : 0;
    s.mv += (Math.min(1, sp / (d.speed * 0.5)) - s.mv) * Math.min(1, dt * 12);
    s.ph += air
      ? dt * (d.r > 0.8 ? 4 : 6.5)
      : sea
        ? dt * (0.6 + sp * 2.4)
        : (dt * speed * sp * 2.75) / hip(u.type);
    if (!v.inView(x, z, 4 + d.h)) {
      continue;
    }
    if (!v.reveal && u.owner !== me && !w.sees(me, u)) {
      continue;
    }
    const raw = u.dir / D4;
    let k = s.k;
    if (k < 0 || Math.abs(((((raw - k) % 8) + 12) % 8) - 4) > 0.62) {
      k = s.k = facing(u.dir);
    } // hysteresis stops direction flicker
    const Y = unitY(w, u, x, z);
    s.y = s.y === null ? Y : s.y + (Y - s.y) * Math.min(1, dt * 9);
    const y =
      s.y + (air ? Math.sin(t * 1.3 + s.n) * 0.1 : sea ? Math.sin(t * 1.4 + s.n) * 0.025 : 0);
    const p = P[u.owner];
    const load = loadOf(u);
    const work = load ?? (fishes(u) ? 'fisher' : undefined);
    const look = work ?? lookOf(p, u.type);
    const vr = work ? 0 : toolOf(u);
    const wk = F.walk + ((((((s.ph / 6.2832) * WALK) | 0) % WALK) + WALK) % WALK);
    const fr =
      k * PER +
      (u.sw >= 0 && s.mv < 0.5
        ? F.atk + Math.min(ATK - 1, (((u.sw + alpha * 0.05) / 0.75) * ATK) | 0)
        : s.mv > 0.15 || air || u.type === 'tideRider'
          ? wk
          : F.idle);
    const fl = w.tick - (u.lastHit ?? -99) < 3 ? 0.45 : 0;
    const tc = d.cat === 'animal' && !u.owner ? [0.6, 0.5, 0.4] : rgbOf(p.color);
    const [S, first] = v.unit(modelFor(look, u.id), vr, k);
    S.add(x, y, z, fr - first, tc, (u.id % 64) * 0.0006, u.hid ? 0.5 : 1, fl);
    if (v.hover === u.id) {
      S.as('rim').add(x, y, z, fr - first, tc);
    }
    const wet = look === 'fisher' && fr - k * PER === WET;
    if (wet && !s.wet) {
      splash(v, x, y, z, k);
    }
    s.wet = wet;
    if (air) {
      v.shade.add(x, Math.max(WATER_Y, w.height(x, z)), z, d.r * 0.9, '#000000');
    }
    v.shown.push({
      e: u,
      k: 0,
      x,
      y: y - (air ? 0.3 : 0),
      z,
      r: Math.max(0.2, u.r * 0.8),
      d: Math.max(0.2, u.r * 0.8),
      h: d.h,
    });
    if (sel.has(u.id)) {
      v.ring.add(
        x,
        Math.max(WATER_Y, w.height(x, z)),
        z,
        u.r + 0.16,
        u.owner === me ? '#ffffff' : w.foe(me, u.owner) && u.owner ? '#ff5a43' : '#ffe27a',
      );
    }
    if (s.mv > 0.5 && sea && Math.random() < dt * 9) {
      v.fx.puff(x - Math.sin(u.dir) * d.r, WATER_Y + 0.05, z - Math.cos(u.dir) * d.r, 'foam');
    } else if (s.mv > 0.6 && d.r > 0.4 && !air && !sea && Math.random() < dt * 6 * d.r) {
      v.fx.puff(
        x - Math.sin(u.dir) * 0.3,
        y + 0.05,
        z - Math.cos(u.dir) * 0.3,
        y < WATER_Y ? 'foam' : 'dust',
      );
    }
  }
  if (live.size > w.units.length + 80) {
    for (const [k, s] of live) {
      if (t - s.seen > 4) {
        live.delete(k);
      }
    }
  }
}
