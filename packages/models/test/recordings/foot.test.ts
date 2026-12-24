import type { UnitModel } from '../../src/index.ts';
import { unitGeo } from '../../src/index.ts';
import { foot } from '../../src/units/foot.ts';
import { matchesRecording } from '../support/recorded.ts';

for (const u of Object.keys(foot) as UnitModel[]) {
  matchesRecording('unit', u, () => unitGeo(u));
}
