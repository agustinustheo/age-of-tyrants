// The desktop app has its own copy of the rules, the online play and the pages, written by hand in Blood. This fails when a
// file it was copied from has changed since, so that nothing is done here and forgotten there.
//   pnpm ported                     says what the desktop app still lacks. `pnpm test` asks it first
//   node scripts/ported.ts <files>  once the desktop app has the change too, or does not need it: notes these files as done
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';

const ROOT = join(import.meta.dirname, '..');
const LIST = join(ROOT, 'apps/desktop/ported.txt');
/** What was copied by hand, and where the copy is. Models, pictures and sounds are not here: it uses the same ones. */
const COPIES = [
  ['packages/sim/src', 'apps/desktop/sim'],
  ['packages/net/src', 'apps/desktop/net'],
  ['packages/rooms/src', 'apps/desktop/net'],
  ['packages/models/src/material', 'apps/desktop/client/src/mac/gfx.metal'],
  ['apps/web/index.html', 'apps/desktop/client'],
  ['apps/web/src', 'apps/desktop/client'],
] as const;
/** Start-up of the page, and reports, which the desktop app does not send. */
const WEB_ONLY = ['apps/web/src/main.ts', 'apps/web/src/env.d.ts', 'apps/web/src/telemetry/'];

function filesIn(path: string): string[] {
  if (/\.\w+$/.test(path)) {
    return [path];
  }
  return readdirSync(join(ROOT, path), { recursive: true, withFileTypes: true })
    .filter((f) => f.isFile() && !f.name.startsWith('.'))
    .map((f) => relative(ROOT, join(f.parentPath, f.name)).split(sep).join('/'));
}

const digest = (path: string): string =>
  createHash('sha256')
    .update(readFileSync(join(ROOT, path), 'utf8').replaceAll('\r\n', '\n'))
    .digest('hex')
    .slice(0, 16);

const now = new Map(
  COPIES.flatMap(([from]) => filesIn(from))
    .filter((f) => !WEB_ONLY.some((w) => f.startsWith(w)))
    .map((f) => [f, digest(f)]),
);
const done = new Map(
  (existsSync(LIST) ? readFileSync(LIST, 'utf8') : '')
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => {
      const [hash, file] = line.split(' ');
      return [file, hash];
    }),
);

const files = process.argv.slice(2);
for (const file of files) {
  const hash = now.get(file);
  if (hash) {
    done.set(file, hash);
  } else if (!done.delete(file)) {
    console.error(`The desktop app has no copy of ${file}.`);
    process.exit(1);
  }
}
if (files.length) {
  const lines = [...done].sort(([a], [b]) => (a < b ? -1 : 1)).map(([f, hash]) => `${hash} ${f}\n`);
  writeFileSync(LIST, lines.join(''));
}

const open = [...new Set([...now.keys(), ...done.keys()])]
  .filter((f) => now.get(f) !== done.get(f))
  .sort();
if (open.length) {
  console.error('The desktop app does not have these changes yet:\n');
  for (const f of open) {
    const what = !done.has(f) ? 'new' : now.has(f) ? 'changed' : 'removed';
    const home = COPIES.find(([from]) => f.startsWith(from))?.[1] ?? 'apps/desktop';
    console.error(`  ${what.padEnd(8)}${f}  ->  ${home}`);
  }
  console.error(
    `\nMake the same change there and test it: apps/desktop/README.md says how. Then note each file as done:\n\n  node scripts/ported.ts ${open.join(' ')}\n`,
  );
  process.exit(1);
}
console.log(`The desktop app has all ${now.size} files.`);
