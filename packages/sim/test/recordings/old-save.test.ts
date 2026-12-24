import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { World } from '../../src/index.ts';
import { hashWorld } from '../support/trace.ts';

const fixture = (name: string) =>
  readFileSync(new URL(`../fixtures/${name}`, import.meta.url), 'utf8');

test('a battle saved by the JavaScript game loads and goes on as it did there', () => {
  const save = JSON.parse(fixture('old-save.json'));
  const w = new World(save.cfg, save);
  const trace = [hashWorld(w)];
  for (let i = 1; i <= 3000; i++) {
    w.step();
    w.ev.length = 0;
    if (i % 500 === 0) {
      trace.push(hashWorld(w));
    }
  }
  expect(trace).toEqual(JSON.parse(fixture('old-save-trace.json')));
});
