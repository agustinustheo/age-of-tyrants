import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import * as sim from '../../src/index.ts';
import { canonical, hashText } from '../support/trace.ts';

const recorded: { maps: Record<string, string>; data: Record<string, string> } = JSON.parse(
  readFileSync(new URL('../fixtures/maps-and-tables.json', import.meta.url), 'utf8'),
);
const hash = (v: unknown) => hashText(canonical(v)).toString(36);

test.each(Object.entries(recorded.maps))('map %s is made as recorded', (name, expected) => {
  const [kind, size, players, seed] = name.split('-');
  const m = sim.generateMap(kind as sim.MapId, +size, +players, +seed);
  expect(hash({ ...m, ter: [...m.ter], hgt: [...m.hgt] })).toBe(expected);
});

test.each(Object.entries(recorded.data))('table %s is as recorded', (name, expected) => {
  expect(hash((sim as Record<string, unknown>)[name])).toBe(expected);
});
