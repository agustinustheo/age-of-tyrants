import type { UnitModel } from '../../src/index.ts';
import { unitGeo } from '../../src/index.ts';
import { upgraded } from '../../src/units/upgraded.ts';
import { matchesRecording } from '../support/recorded.ts';

// every second one, so that two files share the work
for (const u of (Object.keys(upgraded) as UnitModel[]).filter((_, i) => i % 2 === 0)) {
  matchesRecording('unit', u, () => unitGeo(u));
}
