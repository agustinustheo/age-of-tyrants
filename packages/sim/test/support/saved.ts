import { readFileSync } from 'node:fs';
import { World } from '../../src/index.ts';
import { hashWorld } from './trace.ts';

/** Loads the battle the JavaScript game saved, goes on for 3000 ticks, and hashes it every 500. */
export function savedTrace(): string[] {
  const text = readFileSync(new URL('../fixtures/old-save.json', import.meta.url), 'utf8');
  const save = JSON.parse(text);
  const w = new World(save.cfg, save);
  const trace = [hashWorld(w)];
  for (let i = 1; i <= 3000; i++) {
    w.step();
    w.ev.length = 0;
    if (i % 500 === 0) {
      trace.push(hashWorld(w));
    }
  }
  return trace;
}
