// Cuts the trailer from the recorded shots, the paintings and the game's own music and sounds.
//
//   node apps/video/edit.mjs                         -> <work>/trailer.mp4 and <work>/poster.png
//   node apps/video/edit.mjs --art <folder>          paintings from another folder (default: concept/ of this checkout)
//   node apps/video/edit.mjs --painting emerald=<file>   one painting from somewhere else; may be given more than once
//   node apps/video/edit.mjs --list                  print the cut list and stop
//   node apps/video/edit.mjs --steps words,paintings only these steps: words paintings sounds picture sound join
//
// Every cut sits on a beat of the title theme. Record the shots first (capture.mjs --all).
// Ports: the game on 48943 and Chrome's debugging port on 48944, only while the words are drawn.
import { spawn, spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch } from './lib/chrome.mjs';

const HERE = dirname(fileURLToPath(import.meta.url)), ROOT = resolve(process.env.GAME_ROOT || join(HERE, '../..')), WORK = resolve(process.env.TRAILER_WORK || join(HERE, 'work'));
const FFMPEG = process.env.FFMPEG || '/opt/homebrew/bin/ffmpeg', FFPROBE = FFMPEG.replace(/ffmpeg$/, 'ffprobe'), GAME = 48943, DEBUG = 48944;
const args = process.argv.slice(2), flags = k => { const L = []; for (let i; (i = args.indexOf(k)) >= 0;) L.push(args.splice(i, 2)[1]); return L; }, has = k => { const i = args.indexOf(k); if (i < 0) return false; args.splice(i, 1); return true; };

// ---------------------------------------------------------------- the paintings: change them here, or with --art and --painting
const ART = resolve(flags('--art')[0] || join(ROOT, 'concept'));
const PAINT = Object.fromEntries(['title', 'emerald', 'jade', 'frost', 'sky', 'sapphire', 'ivory', 'pale', 'iron'].map(k => [k, join(ART, k + '.png')]));
for (const p of flags('--painting')) { const [k, file] = p.split('='); if (!PAINT[k] || !file) throw new Error('--painting wants name=file, with a name from: ' + Object.keys(PAINT).join(' ')); PAINT[k] = resolve(file); }
const TITLE_CROP = 'crop=iw-90:ih-51:90:0'; // the game's title screen leaves out the left 90 and the bottom 51 pixels

// ---------------------------------------------------------------- the music and its beats
const MUSIC = join(ROOT, 'audio/title.mp3'), FIRST_HIT = 115.96, LEAD = .03, BEAT = 1.3633 / 2, FPS = 60, SR = 48000;
const TOTAL = 69.5, END = Math.round(TOTAL * FPS), at = b => Math.round((LEAD + b * BEAT) * FPS); // frame of a beat

// ---------------------------------------------------------------- the cut: [what, first beat, last beat]
const FACTIONS = ['emerald', 'jade', 'frost', 'sky', 'sapphire', 'ivory', 'pale', 'iron'], cap = s => s[0].toUpperCase() + s.slice(1);
const CUT = [
  ['n1', 0, 6], ['n2', 6, 11], ['n3', 11, 16],
  ['f1', 16, 20], ['f2', 20, 24], ['f3', 24, 28], ['f4', 28, 32],
  ['g1', 32, 36], ['g2', 36, 40], ['g3', 40, 44], ['g4', 44, 48],
  ['t1', 48, 52], ['t2', 52, 56], ['t3', 56, 60], ['t4', 60, 64], ['t5', 64, 68], ['t6', 68, 72],
  ...FACTIONS.flatMap((f, i) => [['paint:' + f, 72 + 2 * i, 73 + 2 * i], ['u' + cap(f), 73 + 2 * i, 74 + 2 * i]]),
  ['paint:title', 88, null],
].map(([name, a, b]) => ({ name, a: a ? at(a) : 0, b: b === null ? END : at(b) }));
// The words on screen: [file, text, style, first beat, seconds shown, fade in, fade out]
const WORDS = [
  ['w-nesting', 'Nesting Age', 'age', 0, 2.5, .5, .4], ['w-feather', 'Feather Age', 'age', 16, 2.3, .2, .4], ['w-fang', 'Fang Age', 'age', 32, 2.3, .2, .4], ['w-tyrant', 'Tyrant Age', 'age', 48, 2.3, .2, .4],
  ['w-factions', 'Eight factions', 'age', 72, 3.2, .15, .35],
  ['w-shade', '', 'shade', 88, 99, 0, 0], ['w-title', 'Age of Tyrants', 'title', 96, 99, .1, 0], ['w-line', 'Play it in your browser.', 'line', 96.7, 99, .4, 0],
];
// Sounds added by hand, all from the game's own recordings: [beat, sound, left or right, size, loudness]
const CUES = [
  [52.2, 'roar', -.2, 1.5, .8], [73, 'steel', 0, 1, 1], [75, 'raptor', 0, 1, 1.2], [77, 'raptor', .1, 1, 1.2], [79, 'ptero', 0, 1, 1.3], [81, 'roar', -.1, 1, .8], [83, 'roar', .1, 1.5, .8], [85, 'roar', -.1, 1.5, .8], [87, 'roar', .1, 1.5, .9],
  [96, 'roar', 0, 1.6, 1.25],
];
// How loud the sounds are beside the music: quiet work in the first ages, and battles held under the music at its loudest.
const SFX = .55, SFX_BY_AGE = { n: 1.5, f: 1.3, g: 1, t: .75 }, FADE_IN = .6, FADE_OUT = [TOTAL - .9, .8];

if (has('--list')) { for (const s of CUT) console.log(s.name.padEnd(16), (s.a / FPS).toFixed(2).padStart(6), (s.b / FPS).toFixed(2).padStart(6), String(s.b - s.a).padStart(4), 'frames'); process.exit(0); }

const run = (cmd, a, opt = {}) => new Promise((y, n) => { const p = spawn(cmd, a, { stdio: ['ignore', 'pipe', 'pipe'], ...opt }); let out = '', err = ''; p.stdout.on('data', d => { out += d; }); p.stderr.on('data', d => { err += d; }); p.on('close', c => c ? n(new Error(`${cmd} ${c}: ${err.slice(-2000)}`)) : y(out + err)); });
const ff = a => run(FFMPEG, ['-v', 'error', '-y', ...a]);
const frames = async file => +(await run(FFPROBE, ['-v', 'error', '-select_streams', 'v:0', '-count_packets', '-show_entries', 'stream=nb_read_packets', '-of', 'csv=p=0', file])).trim();
const CARDS = join(WORK, 'cards'); await mkdir(CARDS, { recursive: true });
const X264 = ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '8', '-pix_fmt', 'yuv444p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-r', String(FPS)];

// ---------------------------------------------------------------- 1. the words, drawn by the game's own page in the game's own fonts
async function words() {
  const game = spawn(process.execPath, [join(ROOT, 'dev/serve.mjs')], { cwd: ROOT, env: { ...process.env, PORT: String(GAME) }, stdio: 'ignore' }); let page = null;
  try {
    for (let i = 0; ; i++) { try { if ((await fetch(`http://127.0.0.1:${GAME}/index.html`)).ok) break; } catch { /* not up yet */ } if (i > 50) throw new Error('the game server did not start'); await new Promise(y => setTimeout(y, 100)); }
    page = await launch({ port: DEBUG }); await page.goto(`http://127.0.0.1:${GAME}/index.html`);
    const draw = async (text, style) => page.run(`(async () => {
      const head = '"Grenze Gotisch"', body = '"Grenze"'; await Promise.all([document.fonts.load('700 100px ' + head, 'Age'), document.fonts.load('600 40px ' + body, 'Play')]);
      if (!document.fonts.check('700 100px ' + head) || !document.fonts.check('600 40px ' + body)) throw new Error('the fonts of the game did not load');
      const c = document.createElement('canvas'); c.width = 1920; c.height = 1080; const x = c.getContext('2d'), text = ${JSON.stringify(text)}, style = ${JSON.stringify(style)}, ink = '#efeae0';
      const shade = (stops) => { const g = x.createLinearGradient(0, 0, 0, 1080); for (const [p, col] of stops) g.addColorStop(p, col); x.fillStyle = g; x.fillRect(0, 0, 1920, 1080); };
      const write = (font, size, px, py, align, space) => { x.font = font + ' ' + size + 'px ' + (font > '650' ? head : body); x.letterSpacing = space + 'px'; x.textAlign = align; x.textBaseline = 'alphabetic'; x.shadowColor = 'rgba(0,0,0,.6)'; x.shadowBlur = 22; x.shadowOffsetY = 4; x.fillStyle = ink; x.fillText(text, px, py); x.shadowColor = 'transparent'; x.fillText(text, px, py); };
      if (style === 'age') { shade([[.66, 'rgba(20,17,15,0)'], [1, 'rgba(20,17,15,.62)']]); write('700', 112, 112, 1000, 'left', -1); }
      if (style === 'shade') shade([[.42, 'rgba(20,17,15,0)'], [.82, 'rgba(20,17,15,.7)'], [1, 'rgba(20,17,15,.88)']]);
      if (style === 'title') write('700', 216, 960, 880, 'center', -2);
      if (style === 'line') write('600', 46, 960, 968, 'center', 1);
      return c.toDataURL('image/png').split(',')[1];
    })()`);
    for (const [file, text, style] of WORDS) await writeFile(join(CARDS, file + '.png'), Buffer.from(await draw(text, style), 'base64'));
  } finally { await page?.close().catch(() => {}); game.kill(); }
}

// ---------------------------------------------------------------- 2. the paintings, each with a slow move towards it
async function paintings() {
  for (const s of CUT) if (s.name.startsWith('paint:')) {
    const k = s.name.slice(6), n = s.b - s.a, title = k === 'title', file = PAINT[k]; if (!existsSync(file)) throw new Error('no painting at ' + file);
    const z = title ? `1+0.075*on/${n}` : `1.015+0.03*on/${n}`, fx = title ? .52 : .5, fy = title ? .34 : .4;
    await ff(['-i', file, '-vf', `${title ? TITLE_CROP + ',' : ''}scale=5760:3240:flags=lanczos,zoompan=z='${z}':x='(iw-iw/zoom)*${fx}':y='(ih-ih/zoom)*${fy}':d=${n}:s=1920x1080:fps=${FPS},scale=out_color_matrix=bt709:out_range=tv`, '-frames:v', String(n), ...X264, join(CARDS, `paint-${k}.mp4`)]);
  }
}

// ---------------------------------------------------------------- 3. the sounds: what the game would have played for each shot, and the cues above
const GAP = { fall: 300, raptor: 160, ptero: 260, steel: 90, stone: 130, clash: 60, arrow: 55, tree: 130, gold: 130, build: 130, farm: 200, thud: 70, die: 70, boom: 80, cannon: 80, roar: 260, splash: 120 }; // js/audio.js
const TAKES = { clash: [5, .5, .12], thud: [3, .6, .12], arrow: [3, .3, .15], cannon: [2, .8, .06], boom: [2, .8, .08], tree: [4, .42, .1], gold: [3, .3, .1], stone: [2, .36, .1], build: [3, .32, .1], farm: [2, .16, .15], die: [4, .42, .1], roar: [4, .75, .08], fall: [1, .8, .08], raptor: [4, .36, .1], ptero: [2, .34, .1], ruin: [2, .8, .06], splash: [1, .35, .1], steel: [4, .28, .1], built: [1, .45, .03] };
async function sounds() {
  let seed = 20261224; const R = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const tapes = {}; for (const k in TAKES) tapes[k] = Array.from({ length: TAKES[k][0] }, (_, i) => { const b = spawnSync(FFMPEG, ['-v', 'error', '-i', join(ROOT, `audio/${k}${i + 1}.mp3`), '-f', 'f32le', '-ac', '1', '-ar', String(SR), '-'], { maxBuffer: 1 << 28 }).stdout; return new Float32Array(b.buffer, b.byteOffset, b.byteLength >> 2); });
  const list = [];
  for (const s of CUT) { const json = join(WORK, 'shots', s.name + '.json'); if (existsSync(json)) for (const [f, k, pan, size] of JSON.parse(await readFile(json, 'utf8')).sounds) if (f < s.b - s.a - 2 && TAKES[k]) list.push({ t: (s.a + f) / FPS, k, pan, size, vol: SFX_BY_AGE[s.name[0]] ?? 1 }); }
  for (const [b, k, pan, size, vol] of CUES) list.push({ t: (LEAD + b * BEAT), k, pan, size, vol, cue: 1 });
  list.sort((a, b) => a.t - b.t); const mix = new Float32Array(Math.round(TOTAL * SR) * 2), last = {}, prior = {}, busy = []; let played = 0;
  for (const e of list) {
    if (!e.cue) { if ((e.t - (last[e.k] ?? -9)) * 1000 < (GAP[e.k] || 40)) continue; if (busy.filter(t => t > e.t).length >= 20) continue; } last[e.k] = e.t;
    const L = tapes[e.k], [, v, jit] = TAKES[e.k]; let i = R() * L.length | 0; if (L.length > 1 && i === prior[e.k]) i = (i + 1) % L.length; prior[e.k] = i;
    const tape = L[i], rate = (1 + (R() - .5) * 2 * jit) / (e.size || 1) ** .45, g = v * (.85 + R() * .3) * e.vol * SFX, th = (Math.max(-.9, Math.min(.9, e.pan)) + 1) * Math.PI / 4, gl = Math.cos(th) * g, gr = Math.sin(th) * g, n = Math.floor(tape.length / rate), o = Math.round(e.t * SR);
    for (let j = 0; j < n && o + j < TOTAL * SR; j++) { const p = j * rate, a = p | 0, s = tape[a] + ((tape[a + 1] ?? 0) - tape[a]) * (p - a); mix[(o + j) * 2] += s * gl; mix[(o + j) * 2 + 1] += s * gr; }
    busy.push(e.t + n / SR); played++;
  }
  const head = Buffer.alloc(44), bytes = mix.length * 4; head.write('RIFF', 0); head.writeUInt32LE(36 + bytes, 4); head.write('WAVEfmt ', 8); head.writeUInt32LE(16, 16); head.writeUInt16LE(3, 20); head.writeUInt16LE(2, 22); head.writeUInt32LE(SR, 24); head.writeUInt32LE(SR * 8, 28); head.writeUInt16LE(8, 32); head.writeUInt16LE(32, 34); head.write('data', 36); head.writeUInt32LE(bytes, 40);
  await writeFile(join(WORK, 'sfx.wav'), Buffer.concat([head, Buffer.from(mix.buffer)])); return { heard: list.length, played };
}

// ---------------------------------------------------------------- 4. the picture
async function picture() {
  const src = s => s.name.startsWith('paint:') ? join(CARDS, `paint-${s.name.slice(6)}.mp4`) : join(WORK, 'shots', s.name + '.mp4'), inp = [], f = [];
  for (const [i, s] of CUT.entries()) { const file = src(s), have = await frames(file), need = s.b - s.a; if (have < need) throw new Error(`${s.name}: ${have} frames recorded, ${need} needed`); inp.push('-i', file); f.push(`[${i}:v]trim=end_frame=${need},setpts=PTS-STARTPTS,format=yuv444p[v${i}]`); }
  f.push(`${CUT.map((_, i) => `[v${i}]`).join('')}concat=n=${CUT.length}:v=1:a=0,fade=t=in:st=0:d=${FADE_IN}[p0]`); let prev = 'p0';
  for (const [j, [file, , , beat, len, fin, fout]] of WORDS.entries()) {
    const t0 = at(beat) / FPS, d = Math.min(len, TOTAL - t0), i = CUT.length + j; inp.push('-loop', '1', '-framerate', String(FPS), '-t', d.toFixed(4), '-i', join(CARDS, file + '.png'));
    f.push(`[${i}:v]scale=in_range=pc:out_range=tv:out_color_matrix=bt709,format=yuva444p${fin ? `,fade=t=in:st=0:d=${fin}:alpha=1` : ''}${fout ? `,fade=t=out:st=${(d - fout).toFixed(4)}:d=${fout}:alpha=1` : ''},setpts=PTS+${t0.toFixed(5)}/TB[w${j}]`, `[${prev}][w${j}]overlay=eof_action=pass:format=yuv444[p${j + 1}]`); prev = 'p' + (j + 1);
  }
  f.push(`[${prev}]fade=t=out:st=${FADE_OUT[0]}:d=${FADE_OUT[1]},trim=end_frame=${END},format=yuv420p[out]`);
  await ff([...inp, '-filter_complex', f.join(';'), '-map', '[out]', '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-profile:v', 'high', '-pix_fmt', 'yuv420p', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv', '-r', String(FPS), '-g', '60', join(WORK, 'picture.mp4')]);
}

// ---------------------------------------------------------------- 5. the sound: music and sounds together, near -14 LUFS, peaks under -1 dB
const loud = async (file, chain = 'anull') => { const o = await run(FFMPEG, ['-hide_banner', '-nostats', '-i', file, '-af', `${chain},ebur128=peak=true`, '-f', 'null', '-']); const s = o.slice(o.lastIndexOf('Summary:')); return { I: +/I:\s+(-?[\d.]+) LUFS/.exec(s)[1], LRA: +/LRA:\s+(-?[\d.]+) LU/.exec(s)[1], TP: +/Peak:\s+(-?[\d.]+) dBFS/.exec(s)[1] }; };
async function sound() {
  const mix = join(WORK, 'mix.wav'), out = join(WORK, 'sound.wav'), start = FIRST_HIT - LEAD;
  await ff(['-ss', start.toFixed(3), '-t', String(TOTAL), '-i', MUSIC, '-i', join(WORK, 'sfx.wav'), '-filter_complex', `[0:a]aresample=${SR},afade=t=in:d=0.012,apad=whole_dur=${TOTAL}[m];[m][1:a]amix=inputs=2:normalize=0,afade=t=out:st=${TOTAL - 1.2}:d=1.2[a]`, '-map', '[a]', '-c:a', 'pcm_f32le', mix]);
  const music = await loud(MUSIC, `atrim=${start}:${start + TOTAL}`), sfx = await loud(join(WORK, 'sfx.wav')), raw = await loud(mix); let gain = -14 - raw.I, done = null;
  for (let i = 0; i < 4; i++) { // a limiter at four times the rate holds the true peak; it takes a little loudness away, so correct once or twice
    await ff(['-i', mix, '-af', `volume=${gain.toFixed(2)}dB,aresample=${SR * 4},alimiter=limit=-1.6dB:attack=3:release=60:level=false,aresample=${SR}`, '-c:a', 'pcm_s24le', out]); done = await loud(out);
    if (Math.abs(done.I + 14) < .25) break; gain += -14 - done.I;
  }
  return { music, sfx, raw, gain: +gain.toFixed(2), done };
}

// ---------------------------------------------------------------- run
const ONLY = flags('--steps')[0]?.split(','), t0 = Date.now(), step = async (name, fn) => { if (ONLY && !ONLY.includes(name)) return null; const t = Date.now(), r = await fn(); console.log(`${name}: ${((Date.now() - t) / 1000).toFixed(0)} s`, r ? JSON.stringify(r) : ''); return r; };
console.log('paintings from', ART, Object.entries(PAINT).filter(([k, v]) => dirname(v) !== ART).map(([k, v]) => `(${k}: ${v})`).join(' '));
await step('words', words); await step('paintings', paintings); await step('sounds', sounds); await step('picture', picture); const levels = await step('sound', sound);
const file = join(WORK, 'trailer.mp4'), poster = join(WORK, 'poster.png');
await step('join', async () => {
  await ff(['-i', join(WORK, 'picture.mp4'), '-i', join(WORK, 'sound.wav'), '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '256k', '-ar', String(SR), '-movflags', '+faststart', '-t', String(TOTAL), file]);
  await ff(['-ss', (TOTAL - 2).toFixed(2), '-i', file, '-frames:v', '1', poster]); const final = await loud(file);
  await writeFile(join(WORK, 'trailer.json'), JSON.stringify({ cut: CUT.map(s => ({ ...s, from: +(s.a / FPS).toFixed(3), to: +(s.b / FPS).toFixed(3) })), paintings: PAINT, levels, final }, null, 1)); return { file, final };
});
console.log(`done in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
