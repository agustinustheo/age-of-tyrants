import type { UnitModel } from '../../src/index.ts';
import { unitGeo } from '../../src/index.ts';
import { ships } from '../../src/units/ships.ts';
import { matchesRecording } from '../support/recorded.ts';

for (const u of Object.keys(ships) as UnitModel[]) {
  matchesRecording('unit', u, () => unitGeo(u));
}
