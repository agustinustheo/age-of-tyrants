// Prints the recording of every model as it is now. From packages/models:
//   pnpm --silent record > /tmp/models.json && mv /tmp/models.json test/fixtures/models.json
import type { FactionId } from '@tyrants/sim';
import * as models from '../src/index.ts';
import type { Kind, Measure } from './support/measure.ts';
import { measure } from './support/measure.ts';

const out: Record<Kind, Record<string, Measure>> = { unit: {}, shot: {}, nature: {}, building: {} };
for (const u of models.UNIT_MODELS) {
  out.unit[u] = measure(models.unitGeo(u));
}
for (const s of models.SHOTS) {
  out.shot[s] = measure(models.shotGeo(s));
}
for (const n of models.NATURES) {
  for (const v of [0, 1, 2]) {
    out.nature[`${n} ${v}`] = measure(models.natureGeo(n, v));
  }
}
for (const s of Object.keys(models.STYLES) as FactionId[]) {
  for (const b of models.BLD_MODELS) {
    out.building[`${s} ${b}`] = measure(models.buildingGeo(b, s));
  }
}
const kinds = Object.entries(out).map(([kind, list]) => {
  const lines = Object.entries(list).map(([name, m]) => `  "${name}": ${JSON.stringify(m)}`);
  return ` "${kind}": {\n${lines.join(',\n')}\n }`;
});
console.log(`{\n${kinds.join(',\n')}\n}`);
