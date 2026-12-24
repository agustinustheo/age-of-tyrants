import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { mapHash, tableHash } from '../support/tables.ts';

const recorded: { maps: Record<string, string>; data: Record<string, string> } = JSON.parse(
  readFileSync(new URL('../fixtures/maps-and-tables.json', import.meta.url), 'utf8'),
);

test.each(Object.entries(recorded.maps))('map %s is made as recorded', (name, expected) => {
  expect(mapHash(name)).toBe(expected);
});

test.each(Object.entries(recorded.data))('table %s is as recorded', (name, expected) => {
  expect(tableHash(name)).toBe(expected);
});
