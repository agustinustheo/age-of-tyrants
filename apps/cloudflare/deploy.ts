// Puts the built game and the Worker on Cloudflare: see docs/hosting.md. It needs a built game and a login.
// The first time it also makes the secret of the server. After that the secret stays as it is, only at Cloudflare.
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));
const SECRET = 'ROOM_SECRET';

/** Runs wrangler. `quiet`: its output comes back instead of going to the screen. */
function wrangler(args: string[], quiet = false) {
  const program = here('node_modules/wrangler/bin/wrangler.js');
  return spawnSync(process.execPath, [program, ...args], {
    cwd: here('.'),
    encoding: 'utf8',
    stdio: quiet ? 'pipe' : 'inherit',
  });
}

function stop(why: string): never {
  console.error(why);
  process.exit(1);
}

if (!existsSync(here('../web/dist/index.html'))) {
  stop('There is no built game. Run pnpm build first.');
}
if (existsSync(here('../web/dist/models.html'))) {
  stop('This build has the model viewer in it. Build it with VITE_MODEL_VIEWER=off for a website.');
}
// the first time a page of Cloudflare opens in the browser, with a button to allow this
const loggedIn = () => wrangler(['whoami', '--json'], true).status === 0;
if (!loggedIn()) {
  if (process.stdin.isTTY) {
    wrangler(['login']);
  }
  if (!loggedIn()) {
    stop('This needs a login at Cloudflare. Run it in a terminal, or set CLOUDFLARE_API_TOKEN.');
  }
}

const listed = wrangler(['secret', 'list', '--format', 'json'], true);
const said = `${listed.stdout}${listed.stderr}`;
if (listed.status !== 0 && !/does not exist|not found|10007/i.test(said)) {
  stop(said);
}
const more = process.argv.slice(2);
if (listed.status === 0 && said.includes(`"${SECRET}"`)) {
  process.exit(wrangler(['deploy', ...more]).status ?? 1);
}

// wrangler takes a secret together with the code only from a file
const folder = mkdtempSync(join(tmpdir(), 'tyrants-'));
try {
  const file = join(folder, 'secret.json');
  writeFileSync(file, JSON.stringify({ [SECRET]: randomBytes(32).toString('hex') }), {
    mode: 0o600,
  });
  process.exitCode = wrangler(['deploy', '--secrets-file', file, ...more]).status ?? 1;
} finally {
  rmSync(folder, { recursive: true });
}
