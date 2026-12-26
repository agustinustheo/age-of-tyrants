// Where the game's files are, and how a page gets the built game.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
export const ROOT = resolve(HERE, '../../..');
/** Recorded shots and everything cut from them. Never committed. */
export const WORK = resolve(process.env.TRAILER_WORK || join(HERE, '../work'));
export const FFMPEG = process.env.FFMPEG || '/opt/homebrew/bin/ffmpeg';

// ffmpeg needs the files themselves, not the addresses a bundler gives them. So the package is found by its name
// and its folders are read as they are.
const ASSETS = fileURLToPath(new URL('..', import.meta.resolve('@tyrants/assets')));
/** The music and the sound effects: `title.mp3`, `clash3.mp3`. */
export const AUDIO = join(ASSETS, 'audio');
/** The paintings of the title and the factions. */
export const ART = join(ASSETS, 'art');

/**
 * Serves the built game (apps/web/dist) with the game's own server on this computer only.
 * Returns the address of the page and how to stop the server.
 */
export async function serveGame(port) {
  const server = join(ROOT, 'apps/server/dist/main.js');
  for (const built of [server, join(ROOT, 'apps/web/dist/index.html')]) {
    if (!existsSync(built)) {
      throw new Error(`There is no built game (${built} is missing). Run pnpm build first.`);
    }
  }
  const proc = spawn(process.execPath, [server], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(port), WEB_DIR: join(ROOT, 'apps/web/dist') },
    stdio: 'ignore',
  });
  const url = `http://127.0.0.1:${port}/index.html`;
  for (let i = 0; ; i++) {
    try {
      if ((await fetch(url)).ok) {
        break;
      }
    } catch {
      // not up yet
    }
    if (i > 50) {
      proc.kill();
      throw new Error('the game server did not start');
    }
    await new Promise((y) => setTimeout(y, 100));
  }
  return { url, stop: () => proc.kill() };
}
