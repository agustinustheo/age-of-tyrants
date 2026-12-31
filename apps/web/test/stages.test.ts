import type { TechId } from '@tyrants/sim';
import { TECHS } from '@tyrants/sim';
import { expect, test } from 'vitest';
import { lookAfter, lookOf } from '../src/view/stages.ts';

const knows = (...t: TechId[]) => ({ techs: new Set(t) });

test('units look like what their player knows', () => {
  expect(lookOf(knows(), 'flanker')).toBe('flanker');
  expect(lookOf(knows('loom', 'flank2'), 'flanker')).toBe('flanker2');
  expect(lookOf(knows('flank2', 'flank3'), 'flanker')).toBe('flanker3');
  expect(lookOf(knows('flank2', 'flank3'), 'breacher')).toBe('breacher');
});

test('the button of an upgrade shows what it brings', () => {
  expect(lookAfter(TECHS.flank2)).toBe('flanker2');
  expect(lookAfter(TECHS.flank3)).toBe('flanker3');
  expect(lookAfter(TECHS.ram2)).toBe('breacher2');
  expect(lookAfter(TECHS.elite_iron)).toBe('tyrantRider2');
  expect(lookAfter(TECHS.loom)).toBeUndefined();
});
