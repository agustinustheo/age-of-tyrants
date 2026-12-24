import type { UnitModel } from '../../src/index.ts';
import { unitGeo } from '../../src/index.ts';
import { flyers } from '../../src/units/flyers.ts';
import { matchesRecording } from '../support/recorded.ts';

for (const u of Object.keys(flyers) as UnitModel[]) {
  matchesRecording('unit', u, () => unitGeo(u));
}
