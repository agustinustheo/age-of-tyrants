// Which pictures each unit, building and tree needs.
import type { NatureModel, UnitModel } from '@tyrants/models';
import { buildingGeo, FISHER, natureGeo, plainName, unitGeo, unitOf } from '@tyrants/models';
import type { BuildingId, FactionId } from '@tyrants/sim';
import { BUILDINGS, UNITS } from '@tyrants/sim';
import type { Sheet } from './bake.ts';
import { bake, tryBake } from './bake.ts';
import type { BakeOptions, Frame } from './pack.ts';

/** Pictures of a unit in each of 8 directions: standing, walking, a swing, and falling. */
export const DIRS = 8;
export const WALK = 8;
export const ATK = 6;
export const DIE = 3;
export const PER = 1 + WALK + ATK + DIE;
/** First frame of each. */
export const F = { idle: 0, walk: 1, atk: 1 + WALK, die: 1 + WALK + ATK };

/** The pose of a thrust. One that comes twice is drawn once. */
function thrust(i: number, rest: number): Frame {
  const vr = FISHER.thrust[i];
  const first = FISHER.thrust.indexOf(vr);
  return { vr, ...(first < i ? { as: rest + F.atk + first } : {}) };
}

function unitSpec(
  type: UnitModel,
  vr = 0,
  scale = 1,
  only?: number,
): [geos: ReturnType<typeof unitGeo>[], fr: Frame[], o: BakeOptions] {
  const known = unitOf(type);
  const fisher = plainName(type) === 'fisher';
  const load = !known && !fisher;
  const d = known ?? UNITS.villager;
  const air = d.domain === 'air';
  const sea = d.domain === 'water';
  const fr: Frame[] = [];
  for (let k = only ?? 0; k < (only === undefined ? DIRS : only + 1); k++) {
    const yaw = (k * Math.PI) / 4;
    const b = { yaw, vr: fisher ? FISHER.walk : vr };
    const rest = fr.length;
    const calm = d.volley || load ? { as: rest } : {}; // on the howdah the archers do the shooting: the animal just stands. Nobody works or dies with a load in hand
    fr.push({ ...b, ...(fisher ? { vr: FISHER.ready } : {}), phase: air ? 0.6 : 0, time: 0.4 });
    for (let i = 0; i < WALK; i++) {
      fr.push({
        ...b,
        phase: (i / WALK) * 6.2832,
        move: 1,
        time: (i / WALK) * 1.396,
        pitch: air ? 0.08 : 0,
      });
    }
    for (let i = 0; i < ATK; i++) {
      fr.push({
        ...b,
        ...calm,
        ...(fisher ? thrust(i, rest) : {}),
        atk: (i + 0.5) / ATK,
        time: 0.4 + i * 0.1,
        phase: air ? (i / ATK) * 6.2832 : 0,
      });
    }
    for (let i = 1; i <= DIE; i++) {
      const t = i / DIE;
      fr.push({
        ...b,
        ...(known && !vr ? {} : { as: rest }), // whoever falls lets go of tools and loads
        roll: (sea ? 0.4 : 1.45) * t,
        y: sea ? -0.12 * i : d.r * 0.32 * t,
        time: 0.4,
      });
    }
  }
  return [
    [unitGeo(type)],
    fr,
    {
      shadow: !air && !sea,
      flap: air,
      margin: fisher ? 0.14 : air ? 0.4 : d.r > 0.5 ? 0.3 : 0.22,
      poses: fisher,
      scale,
    },
  ];
}

/** `vr` picks the tools a villager holds. `only` leaves out all but one of the 8 directions. */
export const bakeUnit = (type: UnitModel, vr = 0, scale = 1, only?: number): Sheet =>
  bake(...unitSpec(type, vr, scale, only));

export const tryBakeUnit = (
  type: UnitModel,
  vr = 0,
  scale = 1,
  only?: number,
  maxHeight?: number,
): Sheet | null => tryBake(...unitSpec(type, vr, scale, only), maxHeight);

/** Frames of a building: finished, three stages of work, rubble, and the turning mill. */
export const BF = { full: 0, s1: 1, s2: 2, s3: 3, rubble: 4, spin: 5 };

function buildingSpec(
  type: BuildingId,
  style: FactionId,
  rot: 0 | 1 = 0,
  scale = 1,
): [geos: ReturnType<typeof buildingGeo>[], fr: Frame[], o: BakeOptions] {
  const d = BUILDINGS[type];
  const yaw = rot ? Math.PI / 2 : 0;
  const size = Math.max(d.w, d.d);
  const sc = d.wall ? undefined : { s: size, sy: Math.min(1, (d.h / size) * 1.05), clip: 1e3 };
  const b = { yaw };
  const fr: Frame[] = [
    { ...b, time: 0.4 },
    { ...b, clip: 0.07, extra: sc },
    { ...b, clip: d.h * 0.3, extra: sc },
    { ...b, clip: d.h * 0.62, extra: sc },
    // enough of a wonder stays to see which one it was
    { ...b, clip: type === 'wonder' ? 0.9 : Math.min(0.3, d.h * 0.3) },
  ];
  if (type === 'mill') {
    for (let i = 0; i < 8; i++) {
      fr.push({ ...b, time: ((i / 8) * (Math.PI / 2)) / 0.9 });
    }
  }
  return [
    [buildingGeo(type, style), buildingGeo('scaffold', style)],
    fr,
    { margin: 0.08, deep: type === 'dock', shadow: type !== 'dock', scale },
  ];
}

export const bakeBuilding = (
  type: BuildingId,
  style: FactionId,
  rot: 0 | 1 = 0,
  scale = 1,
): Sheet => bake(...buildingSpec(type, style, rot, scale));

export const tryBakeBuilding = (
  type: BuildingId,
  style: FactionId,
  rot: 0 | 1 = 0,
  scale = 1,
): Sheet | null => tryBake(...buildingSpec(type, style, rot, scale));

const TREES: readonly NatureModel[] = ['oak', 'redwood', 'fern', 'palm', 'pine'];

function natureSpec(
  kind: NatureModel,
  v: number,
  scale = 1,
): [geos: ReturnType<typeof natureGeo>[], fr: Frame[], o: BakeOptions] {
  const tree = TREES.includes(kind);
  const fr: Frame[] = [{ yaw: v * 2 }];
  if (tree) {
    for (const r of [0.5, 1.1, 1.5]) {
      fr.push({ yaw: v * 2, roll: r });
    }
  }
  if (kind === 'fish') {
    for (let i = 1; i < 4; i++) {
      fr.push({ yaw: i * 0.39, time: i });
    }
  }
  return [
    [natureGeo(kind, v)],
    fr,
    {
      shadow: kind !== 'fish' && kind !== 'tuft',
      leaf: tree || kind === 'bush',
      margin: 0.14,
      scale,
    },
  ];
}

export const bakeNature = (kind: NatureModel, v: number, scale = 1): Sheet =>
  bake(...natureSpec(kind, v, scale));

export const tryBakeNature = (kind: NatureModel, v: number, scale = 1): Sheet | null =>
  tryBake(...natureSpec(kind, v, scale));
