import type { FactionId } from '@tyrants/sim';
import { expect, test } from 'vitest';
import {
  BLD_MODELS,
  buildingGeo,
  NATURES,
  natureGeo,
  SHOTS,
  shotGeo,
  STYLES,
  UNIT_MODELS,
} from '../../src/index.ts';
import { matchesRecording, recorded } from '../support/recorded.ts';

for (const s of SHOTS) {
  matchesRecording('shot', s, () => shotGeo(s));
}
for (const n of NATURES) {
  for (const v of [0, 1, 2]) {
    matchesRecording('nature', `${n} ${v}`, () => natureGeo(n, v));
  }
}
for (const s of Object.keys(STYLES) as FactionId[]) {
  for (const b of BLD_MODELS) {
    matchesRecording('building', `${s} ${b}`, () => buildingGeo(b, s));
  }
}
test('no model that was recorded has gone', () => {
  expect([...UNIT_MODELS].sort()).toEqual(Object.keys(recorded.unit).sort());
  expect(Object.keys(recorded.building)).toHaveLength(
    BLD_MODELS.length * Object.keys(STYLES).length,
  );
});
