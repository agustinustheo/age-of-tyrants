import type { UnitId } from '@tyrants/sim';
import { TECHS, UNITS } from '@tyrants/sim';
import { expect, test } from 'vitest';
import {
  modelAt,
  plainName,
  stageOf,
  UNIT_MODELS,
  unitGeo,
  unitOf,
  upgradesOf,
  WOMAN,
} from '../src/index.ts';

const lines = (Object.keys(UNITS) as UnitId[]).filter((u) => upgradesOf(u).length);

test.each(lines)('%s looks different after each upgrade', (unit) => {
  const looks = [unit, ...upgradesOf(unit).map((_, i) => modelAt(unit, i + 1))];
  expect(new Set(looks).size).toBe(looks.length);
  expect(new Set(looks.map((t) => unitGeo(t).attributes.position.count)).size).toBe(looks.length);
  const woman = UNIT_MODELS.some((t) => t === unit + WOMAN);
  for (const t of looks) {
    expect(plainName(t)).toBe(unit);
    expect(unitOf(t)).toBe(UNITS[unit]);
    expect(UNIT_MODELS.some((k) => k === t + WOMAN)).toBe(woman);
  }
});

test('each upgrade of a line needs the one before', () => {
  for (const unit of lines) {
    const all = upgradesOf(unit);
    for (const [i, t] of all.entries()) {
      expect(all.findIndex((k) => k.id === t.req)).toBe(i - 1);
      expect(stageOf(unit, new Set(all.slice(0, i + 1).map((k) => k.id)))).toBe(i + 1);
    }
  }
  expect(stageOf('flanker', new Set([TECHS.loom.id, TECHS.militia2.id]))).toBe(0);
  expect(modelAt('shaman', 0)).toBe('shaman');
});
