export { FISHER, STRIKE } from './people/fisher.ts';
export { BEASTS, warm } from './worker/warm.ts';
export type { BuildingModel, NatureModel, ShotModel, UnitModel } from './library.ts';
export {
  BLD_MODELS,
  buildingGeo,
  modelAt,
  NATURES,
  natureGeo,
  SHOTS,
  shotGeo,
  UNIT_MODELS,
  unitGeo,
} from './library.ts';
export type { Style } from './buildings/styles.ts';
export { STYLES } from './buildings/styles.ts';
export { plainName, stageOf, unitOf, upgradesOf, WOMAN } from './units/names.ts';
export { SIZE } from './units/scale.ts';
export { Batch } from './material/batch.ts';
export type { MaterialOptions } from './material/material.ts';
export { depthMaterial, unitMaterial } from './material/material.ts';
export { NOISE, VERT_HEAD } from './material/shader.ts';
export { U, wearLivery } from './material/uniforms.ts';
export type { Picture } from './paint/sheet.ts';
export { paintLivery } from './paint/livery.ts';
export { A, M } from './shape/channels.ts';
export { col, mix, shade } from './shape/colour.ts';
export type { ModelData, ModelGeometry } from './shape/geo.ts';
export { Geo } from './shape/geo.ts';
export type { Colour, Rgb, Vec } from './shape/types.ts';
