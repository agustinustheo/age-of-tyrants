import type { UnitModel } from '../../src/index.ts';
import { unitGeo } from '../../src/index.ts';
import { wild } from '../../src/units/wild.ts';
import { matchesRecording } from '../support/recorded.ts';

for (const u of Object.keys(wild) as UnitModel[]) {
  matchesRecording('unit', u, () => unitGeo(u));
}
