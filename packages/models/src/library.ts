// Every model by name. Each is made once, the first time it is asked for.
import type { FactionId, UnitId } from '@tyrants/sim';
import { BUILDING } from './buildings/catalogue.ts';
import { Kit } from './buildings/kit.ts';
import { NATURE } from './nature.ts';
import type { ModelGeometry, SentModel } from './shape/geo.ts';
import { Geo } from './shape/geo.ts';
import { SHOT } from './shots.ts';
import { UNIT } from './units/catalogue.ts';
import { stageName } from './units/names.ts';

export type UnitModel = keyof typeof UNIT;
export type NatureModel = keyof typeof NATURE;
export type ShotModel = keyof typeof SHOT;
export type BuildingModel = keyof typeof BUILDING;

const names = <T extends object>(o: T) => Object.keys(o) as (keyof T & string)[];
export const UNIT_MODELS = names(UNIT);
export const NATURES = names(NATURE);
export const SHOTS = names(SHOT);
export const BLD_MODELS = names(BUILDING);

const NAMED = new Map<string, UnitModel>(UNIT_MODELS.map((t) => [t, t]));
/** What a unit looks like after that many upgrades of its line. */
export const modelAt = (unit: UnitId, stage: number): UnitModel =>
  NAMED.get(stageName(unit, stage)) ?? unit;

const ready = new Map<string, ModelGeometry>();

function make<G extends Geo>(key: string, kit: () => G, draw: (g: G) => unknown): ModelGeometry {
  let model = ready.get(key);
  if (!model) {
    const g = kit();
    draw(g);
    model = g.build();
    ready.set(key, model);
  }
  return model;
}
const plain = () => new Geo();

export const unitGeo = (t: UnitModel): ModelGeometry => make(`u${t}`, plain, UNIT[t]);
export const natureGeo = (t: NatureModel, v = 0): ModelGeometry =>
  make(`n${t}${v}`, plain, (g) => NATURE[t](g, v));
export const shotGeo = (t: ShotModel): ModelGeometry => make(`s${t}`, plain, SHOT[t]);
export const buildingGeo = (t: BuildingModel, style: FactionId): ModelGeometry =>
  make(`b${t}${style}`, () => new Kit(style), BUILDING[t]);

export const hasUnit = (t: UnitModel): boolean => ready.has(`u${t}`);

/** Drops a cached unit geometry (used by workers after transferring its buffers). */
export const forgetUnit = (t: UnitModel): void => {
  ready.delete(`u${t}`);
};

/** Takes in a unit that a worker made, unless it is here already. */
export function putUnit(t: UnitModel, sent: SentModel): void {
  if (!hasUnit(t)) {
    ready.set(`u${t}`, Geo.from(sent));
  }
}
