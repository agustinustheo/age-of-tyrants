// Prints a recording again, for a change that is meant to change how battles go or maps look. From packages/sim:
//   pnpm --silent record battles > /tmp/r.json && mv /tmp/r.json test/fixtures/battles.json
//   pnpm --silent record maps-and-tables > /tmp/r.json && mv /tmp/r.json test/fixtures/maps-and-tables.json
//   pnpm --silent record old-save-trace > /tmp/r.json && mv /tmp/r.json test/fixtures/old-save-trace.json
// To add a battle or a map, put it in the file with any trace or hash first.
import { readFileSync } from 'node:fs';
import { savedTrace } from './support/saved.ts';
import { mapHash, tableHash } from './support/tables.ts';
import type { Recording } from './support/trace.ts';
import { replay } from './support/trace.ts';

const [what = 'battles'] = process.argv.slice(2);
const old = JSON.parse(readFileSync(new URL(`fixtures/${what}.json`, import.meta.url), 'utf8'));
const again = (table: Record<string, string>, hash: (name: string) => string) =>
  Object.fromEntries(Object.keys(table).map((name) => [name, hash(name)]));
const record = () => {
  if (what === 'battles') {
    return (old as Recording[]).map(({ trace: _, ...c }) => ({ ...c, trace: replay(c) }));
  }
  if (what === 'old-save-trace') {
    return savedTrace();
  }
  return { maps: again(old.maps, mapHash), data: again(old.data, tableHash) };
};
const now = record();
console.log(JSON.stringify(now, null, 1));
