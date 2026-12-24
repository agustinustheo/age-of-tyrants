// Measures the game's music, since the editor cannot hear it: loudness over time, tempo and where the beats fall.
//
//   node apps/video/analyze.mjs war1 title        prints a summary and writes <work>/music/<name>.json
//
// Method: spectral flux of a short-time spectrum gives an onset curve; its autocorrelation gives the tempo;
// dynamic programming (Ellis, 2007) places the beats.
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AUDIO, FFMPEG, WORK } from './lib/game.mjs';

const SR = 22050,
  WIN = 1024,
  HOP = 256,
  FR = SR / HOP;

function fft(re, im) {
  // in place, radix 2
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let b = n >> 1;
    for (; j & b; b >>= 1) j ^= b;
    j ^= b;
    if (i < j) {
      [re[i], re[j]] = [re[j], re[i]];
      [im[i], im[j]] = [im[j], im[i]];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const a = (-2 * Math.PI) / len,
      wr = Math.cos(a),
      wi = Math.sin(a);
    for (let i = 0; i < n; i += len) {
      let cr = 1,
        ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const p = i + k,
          q = p + len / 2,
          xr = re[q] * cr - im[q] * ci,
          xi = re[q] * ci + im[q] * cr;
        re[q] = re[p] - xr;
        im[q] = im[p] - xi;
        re[p] += xr;
        im[p] += xi;
        const t = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = t;
      }
    }
  }
}

export function analyze(file) {
  const r = spawnSync(
    FFMPEG,
    ['-v', 'error', '-i', file, '-ac', '1', '-ar', String(SR), '-f', 'f32le', '-'],
    { maxBuffer: 1 << 30 },
  );
  if (r.status) throw new Error(r.stderr.toString());
  const x = new Float32Array(r.stdout.buffer, r.stdout.byteOffset, r.stdout.length >> 2),
    n = Math.floor((x.length - WIN) / HOP),
    hann = Float32Array.from(
      { length: WIN },
      (_, i) => 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / WIN),
    );
  const flux = new Float32Array(n),
    low = new Float32Array(n),
    re = new Float32Array(WIN),
    im = new Float32Array(WIN);
  let prev = new Float32Array(WIN / 2);
  for (let f = 0; f < n; f++) {
    for (let i = 0; i < WIN; i++) {
      re[i] = x[f * HOP + i] * hann[i];
      im[i] = 0;
    }
    fft(re, im);
    const mag = new Float32Array(WIN / 2);
    let s = 0,
      l = 0;
    for (let k = 1; k < WIN / 2; k++) {
      mag[k] = Math.log1p(40 * Math.hypot(re[k], im[k]));
      const d = mag[k] - prev[k];
      if (d > 0) {
        s += d;
        if (k < 10) l += d;
      }
    }
    flux[f] = s;
    low[f] = l;
    prev = mag;
  }
  // onset curve: flux minus its local average
  const on = new Float32Array(n);
  for (let f = 0; f < n; f++) {
    let m = 0,
      c = 0;
    for (let k = Math.max(0, f - 40); k < Math.min(n, f + 40); k++) {
      m += flux[k];
      c++;
    }
    on[f] = Math.max(0, flux[f] - m / c);
  }
  const sd = Math.sqrt(on.reduce((t, v) => t + v * v, 0) / n) || 1;
  for (let f = 0; f < n; f++) on[f] /= sd;
  // tempo: autocorrelation, weighted towards 120
  let best = 0,
    lag = 0;
  const score = {};
  for (let L = Math.round((FR * 60) / 220); L <= Math.round((FR * 60) / 50); L++) {
    let s = 0;
    for (let f = L; f < n; f++) s += on[f] * on[f - L];
    const bpm = (60 * FR) / L,
      wgt = Math.exp(-0.5 * (Math.log2(bpm / 110) / 0.9) ** 2);
    score[L] = s * wgt;
    if (s * wgt > best) {
      best = s * wgt;
      lag = L;
    }
  }
  const top = Object.entries(score)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 40)
    .map(([L, s]) => [+((60 * FR) / L).toFixed(1), +(s / best).toFixed(2)])
    .filter((a, i, A) => A.findIndex((b) => Math.abs(b[0] - a[0]) < 4) === i)
    .slice(0, 5);
  // beats
  const sc = new Float32Array(n),
    from = new Int32Array(n),
    tight = 100;
  for (let f = 0; f < n; f++) {
    let b = -1,
      bs = 0;
    for (let p = Math.max(0, f - 2 * lag); p <= f - Math.round(lag / 2); p++) {
      const v = sc[p] - tight * Math.log((f - p) / lag) ** 2;
      if (b < 0 || v > bs) {
        bs = v;
        b = p;
      }
    }
    sc[f] = on[f] + (b < 0 ? 0 : bs);
    from[f] = b;
  }
  let e = n - 1;
  for (let f = n - 2 * lag; f < n; f++) if (f > 0 && sc[f] > sc[e]) e = f;
  const beats = [];
  for (let f = e; f >= 0; f = from[f]) beats.unshift(+((f * HOP + WIN / 2) / SR).toFixed(3));
  // loudness, in dB, every half second
  const loud = [];
  for (let i = 0; i + SR / 2 <= x.length; i += SR / 2) {
    let s = 0;
    for (let k = i; k < i + SR / 2; k++) s += x[k] * x[k];
    loud.push(+(10 * Math.log10(s / (SR / 2) + 1e-10)).toFixed(1));
  }
  // strongest hits, to cut on: local peaks of the onset curve
  const hits = [];
  for (let f = 2; f < n - 2; f++)
    if (
      on[f] > 2.2 &&
      on[f] >= on[f - 1] &&
      on[f] > on[f + 1] &&
      on[f] >= on[f - 2] &&
      on[f] > on[f + 2]
    )
      hits.push([
        +((f * HOP + WIN / 2) / SR).toFixed(3),
        +on[f].toFixed(1),
        +(low[f] / (flux[f] || 1)).toFixed(2),
      ]);
  return {
    file,
    seconds: +(x.length / SR).toFixed(2),
    bpm: +((60 * FR) / lag).toFixed(1),
    tempi: top,
    beats,
    loud,
    hits,
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  mkdirSync(join(WORK, 'music'), { recursive: true });
  const bar = (v) => ' ▁▂▃▄▅▆▇█'[Math.max(0, Math.min(8, Math.round((v + 42) / 4)))];
  for (const name of process.argv.slice(2)) {
    const a = analyze(join(AUDIO, name + '.mp3'));
    writeFileSync(join(WORK, 'music', name + '.json'), JSON.stringify(a));
    console.log(
      `\n${name}: ${a.seconds} s, ${a.bpm} bpm (candidates ${a.tempi.map((t) => t.join('×')).join(', ')}), ${a.beats.length} beats, ${a.hits.length} hits`,
    );
    for (let i = 0; i < a.loud.length; i += 60)
      console.log(
        String(i / 2).padStart(4) +
          ' s ' +
          a.loud
            .slice(i, i + 60)
            .map(bar)
            .join(''),
      );
  }
}
