import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import type { MapId } from '../../src/index.ts';
import { replay, type Recording } from './trace.ts';

const all: Recording[] = JSON.parse(
  readFileSync(new URL('../fixtures/battles.json', import.meta.url), 'utf8'),
);

/** Checks the recorded battles on one map. Each map has its own file, so that they run side by side. */
export function checkRecordings(map: MapId): void {
  test.each(all.filter((c) => c.map === map))('$name plays as recorded', ({ trace, ...c }) => {
    expect(replay(c)).toEqual(trace);
  });
}
