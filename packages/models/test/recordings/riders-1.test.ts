import type { UnitModel } from '../../src/index.ts';
import { unitGeo } from '../../src/index.ts';
import { riders } from '../../src/units/riders.ts';
import { matchesRecording } from '../support/recorded.ts';

// every third one, so that three files share the work
for (const u of (Object.keys(riders) as UnitModel[]).filter((_, i) => i % 3 === 0)) {
  matchesRecording('unit', u, () => unitGeo(u));
}
