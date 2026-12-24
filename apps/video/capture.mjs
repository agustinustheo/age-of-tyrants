// Records shots of the real game, frame by frame, in headless Chrome.
//
//   node apps/video/capture.mjs dawn herd            record these shots to <work>/shots/<name>.mp4 (+ .json with their sounds)
//   node apps/video/capture.mjs --stills 0,2.5 dawn  only these moments of a shot, as JPEGs in <work>/stills/
//   node apps/video/capture.mjs --survey plains,96,7 one picture of a whole map, to choose places from
//   node apps/video/capture.mjs --all                every shot in shots.js
//
// It needs the built game: run pnpm build first. The game's own server (apps/server) serves apps/web/dist on port
// 48940. The page posts raw frames to this script on 48941, which pipes them into ffmpeg. Chrome's debugging port is
// 48942. <work> is $TRAILER_WORK or apps/video/work.
import { BUILDINGS, DT, FACTIONS, UNITS } from '@tyrants/sim';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch } from './lib/chrome.mjs';
import { FFMPEG, WORK, serveGame } from './lib/game.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)),
  GAME = 48940,
  SINK = 48941,
  DEBUG = 48942;
const args = process.argv.slice(2),
  flag = (k) => {
    const i = args.indexOf(k);
    return i < 0 ? null : args.splice(i, 2)[1];
  },
  has = (k) => {
    const i = args.indexOf(k);
    if (i < 0) return false;
    args.splice(i, 1);
    return true;
  };
const stills = flag('--stills')?.split(',').map(Number),
  survey = flag('--survey'),
  scale = +flag('--scale') || null,
  all = has('--all');

// Before any of the game's scripts: the game's own frame loop never starts (the rig steps it), and chance in the
// page (dust, sparks, camera shake) comes from a seeded source, so a shot comes out the same every time.
// The simulation has its own source of chance and does not use this one.
const FIRST = `window.requestAnimationFrame = () => 0; { let s = 1; window.__seed = n => { s = n >>> 0; }; Math.random = () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }`;

// ---------------------------------------------------------------- where frames go
let take = null; // { ff, done } while a shot is being recorded, or { stills: [...] }
const encoder = (w, h, file, one) => {
  const vf = `vflip,scale=1920:1080:flags=area:out_color_matrix=bt709:out_range=tv`;
  const ff = spawn(
    FFMPEG,
    [
      '-v',
      'error',
      '-y',
      '-f',
      'rawvideo',
      '-pix_fmt',
      'rgba',
      '-s',
      `${w}x${h}`,
      '-r',
      '60',
      '-i',
      '-',
      '-vf',
      vf,
      ...(one
        ? ['-frames:v', '1', '-q:v', '2', '-pix_fmt', 'yuvj444p']
        : [
            '-c:v',
            'libx264',
            '-preset',
            'veryfast',
            '-crf',
            '8',
            '-pix_fmt',
            'yuv444p',
            '-colorspace',
            'bt709',
            '-color_primaries',
            'bt709',
            '-color_trc',
            'bt709',
            '-r',
            '60',
          ]),
      file,
    ],
    { stdio: ['pipe', 'inherit', 'inherit'] },
  );
  return {
    ff,
    done: new Promise((y, n) => ff.on('close', (c) => (c ? n(new Error('ffmpeg ' + c)) : y()))),
  };
};
const sink = createServer(async (q, r) => {
  const head = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' };
  if (q.method === 'OPTIONS') {
    r.writeHead(204, head);
    return r.end();
  }
  if (q.method !== 'POST' || !take) {
    r.writeHead(404, head);
    return r.end();
  }
  try {
    if (take.stills) {
      const e = encoder(take.w, take.h, take.stills.shift(), true);
      q.pipe(e.ff.stdin);
      await e.done;
    } else
      for await (const chunk of q)
        if (!take.ff.stdin.write(chunk)) await new Promise((y) => take.ff.stdin.once('drain', y));
    r.writeHead(204, head);
    r.end();
  } catch (e) {
    console.error(e);
    r.writeHead(500, head);
    r.end();
  }
});
sink.keepAliveTimeout = 3600e3;
sink.headersTimeout = 3601e3;
sink.requestTimeout = 0; // a shot may think for a long time between frames

// ---------------------------------------------------------------- run
let page = null,
  game = null;
const stop = async (code) => {
  await page?.close().catch(() => {});
  game?.stop();
  sink.close();
  process.exit(code);
};
process.on('SIGINT', () => stop(130));
try {
  await new Promise((y) => sink.listen(SINK, '127.0.0.1', y));
  await mkdir(join(WORK, 'shots'), { recursive: true });
  await mkdir(join(WORK, 'stills'), { recursive: true });
  game = await serveGame(GAME);
  page = await launch({ port: DEBUG });
  await page.first(FIRST);
  await page.goto(game.url);
  await page.run(await readFile(join(HERE, 'lib/rig.js'), 'utf8'));
  console.log(
    'graphics:',
    JSON.stringify(
      await page.run(
        `rig.init(${JSON.stringify({ sink: `http://127.0.0.1:${SINK}`, data: { DT, UNITS, BUILDINGS, FACTIONS } })})`,
      ),
    ),
  );
  await page.run(await readFile(join(HERE, 'shots.js'), 'utf8'));
  if (survey) {
    const [map, size, seed] = survey.split(','),
      file = join(WORK, 'stills', `map-${map}-${size}-${seed}.jpg`);
    take = { stills: [file], w: 1920, h: 1080 };
    const cfg = {
      map,
      size: +size,
      seed: +seed,
      players: [
        { name: 'a', faction: 'iron', color: '#c62f1f', ai: null },
        { name: 'b', faction: 'sapphire', color: '#2c5fd0', ai: null },
      ],
    };
    console.log(JSON.stringify(await page.run(`rig.survey(${JSON.stringify(cfg)})`)), file);
  }
  const names = all ? await page.run('Object.keys(SHOTS)') : args;
  for (const name of names) {
    const T = await page.run(`SHOTS[${JSON.stringify(name)}]?.T`);
    if (!T) throw new Error('no shot called ' + name);
    const ss = scale || (await page.run(`SHOTS[${JSON.stringify(name)}].ss || 2`)),
      w = 1920 * ss,
      h = 1080 * ss,
      t0 = Date.now();
    if (stills) {
      take = {
        stills: stills.map((t) => join(WORK, 'stills', `${name}-${t.toFixed(2)}.jpg`)),
        w,
        h,
      };
      const r = await page.run(
        `rig.run(${JSON.stringify(name)}, { scale: ${ss}, only: ${JSON.stringify(stills.map((t) => Math.min(Math.round(T * 60) - 1, Math.round(t * 60))))} })`,
      );
      console.log(
        name,
        'stills',
        r.frames,
        'camera unevenness',
        r.jerk,
        'px',
        JSON.stringify(r.note),
      );
      continue;
    }
    const file = join(WORK, 'shots', name + '.mp4');
    take = encoder(w, h, file);
    const r = await page.run(`rig.run(${JSON.stringify(name)}, { scale: ${ss} })`);
    take.ff.stdin.end();
    await take.done;
    take = null;
    await writeFile(join(WORK, 'shots', name + '.json'), JSON.stringify(r));
    console.log(
      `${name}: ${r.frames} frames, ${r.sounds.length} sounds, camera unevenness ${r.jerk} px, ${((Date.now() - t0) / 1000).toFixed(0)} s -> ${file}`,
    );
  }
  await stop(0);
} catch (e) {
  console.error(e.message || e);
  await stop(1);
}
