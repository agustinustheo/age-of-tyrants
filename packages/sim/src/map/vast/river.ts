// The Long River: it comes in anywhere, winds its way through and leaves anywhere else. Here and there it widens into a
// lake, splits around an island or takes in a smaller stream.
import { cos, hypot, sin } from '../../exact.ts';
import type { Disc, Draft } from '../types.ts';
import { blank, patches, tidy } from './coast.ts';
import { putHomes } from './onland.ts';
import type { Isle, Sketch } from './sketch.ts';
import { Cut, coastNoise, winding } from './strokes.ts';

/** Half the length of a ford along the river. */
const FORD = 3.6;

export function sketchRiver(m: Draft, fate: number): Sketch | null {
  const { N, R } = m;
  const c = N / 2;
  const scale = N / 187;
  const heading = R() * Math.PI * 2;
  const aside = (R() - 0.5) * 0.3 * N;
  const from = { x: c - sin(heading) * aside, z: c + cos(heading) * aside };
  const bends = {
    swing: 0.6 + fate * 1.05,
    long: (85 + R() * 85) * Math.sqrt(scale),
    turn: ((R() - 0.5) * 130) / N,
  };
  const half = (3.2 + 0.021 * N) * (0.85 + R() * 0.65);
  const gone = (x: number, z: number) => Math.min(x, z, N - x, N - z) < -14;
  // from the middle to both ends
  const flow = (turn: 1 | -1): Disc[] =>
    winding(
      R,
      from,
      heading + (turn < 0 ? Math.PI : 0),
      N * 3,
      { ...bends, turn: bends.turn * turn },
      () => half,
      gone,
      0,
    );
  const up = flow(-1);
  const line = [...up.reverse(), ...flow(1).slice(1)];
  const L = line.length;
  if ([line[0], line[L - 1]].some((p) => Math.min(p.x, p.z, N - p.x, N - p.z) > -10)) {
    return null; // it went around in circles
  }

  // its width changes all the way, and most of all where there is a lake
  const isles: Isle[] = [];
  const rough = R() * 900;
  const noise = coastNoise(m, rough);
  line.forEach((p, s) => (p.r = half * (0.62 + m.F(s * 0.035 + rough, 3, 2) * 0.8)));
  const on = (s: number) => line[Math.max(0, Math.min(L - 1, Math.round(s)))];
  const lakes: number[] = [];
  const wanted = Math.floor(R() * 2.7);
  for (let k = 0; k < wanted * 6 && lakes.length < wanted; k++) {
    const s = L * (0.12 + R() * 0.76);
    const at = on(s);
    if (
      Math.min(at.x, at.z, N - at.x, N - at.z) < 0.12 * N ||
      lakes.some((l) => Math.abs(l - s) < 60 * scale)
    ) {
      continue;
    }
    lakes.push(s);
    const more = (5 + R() * 8) * scale;
    const long = (13 + R() * 20) * scale;
    for (let q = Math.ceil(s - long); q <= s + long; q++) {
      const p = on(q);
      p.r = Math.max(p.r, half + more * (1 - ((q - s) / long) * ((q - s) / long)));
    }
    if (more > 7 * scale) {
      isles.push({ x: at.x, z: at.z, r: Math.min(8.5, (half + more) * 0.36), rank: 'middle' });
    }
  }
  const cut = new Cut(N);
  cut.line(line);

  // streams that come in from the side
  const streams = R() < 0.25 ? 0 : 1 + Math.floor(R() * 2);
  for (let k = 0; k < streams; k++) {
    const s = L * (0.15 + R() * 0.7);
    const at = on(s);
    const next = on(s + 3);
    if (Math.min(at.x, at.z, N - at.x, N - at.z) < 20) {
      continue;
    }
    const side = R() < 0.5 ? 1 : -1;
    // away from the bank, a little against the stream
    const [a, b] = [next.x - at.x, next.z - at.z];
    const e = hypot(a, b) || 1;
    const long = N * (0.22 + R() * 0.3);
    const turn = (R() - 0.5) * 0.8;
    const [u, v] = [(-b / e) * side, (a / e) * side];
    const stream = winding(
      R,
      at,
      headingOf(u * cos(turn) - v * sin(turn), u * sin(turn) + v * cos(turn)),
      long,
      { swing: 0.5 + R() * 0.5, long: 46 + R() * 40 },
      (q) => half * 0.75 * (1 - (q / long) * 0.6),
      (x, z, q) =>
        Math.min(x, z, N - x, N - z) < 20 ||
        (q > half + 14 && cut.off[Math.round(z) * N + Math.round(x)] < 6.5),
    );
    if (stream.length > 34) {
      stream[stream.length - 1].r = 4 + R() * 3; // the pool it comes from
      cut.line(stream);
    }
  }

  const d = blank(N);
  const fords = placeFords(m, line, lakes);
  for (let i = 0; i < N * N; i++) {
    const x = i % N;
    const z = (i / N) | 0;
    let w = cut.off[i] + noise(x, z, 0.085, 3) * 6;
    for (const e of isles) {
      w = Math.max(w, e.r - hypot(x - e.x, z - e.z) + noise(x, z, 0.12, 2) * 6);
    }
    if (w < 0) {
      d.wet[i] = 1;
      if (
        cut.near[i] >= 0 &&
        cut.near[i] < L &&
        fords.some((f) => Math.abs(cut.near[i] - f) < FORD)
      ) {
        d.ford[i] = 1;
      }
    }
  }
  tidy(N, d, 60, 25);
  // the streams end inland, so the river leaves two banks: nothing else may be cut off
  const lands = patches(N, (i) => !d.wet[i] || !!d.ford[i]);
  const most = Math.max(...lands.map((l) => l.length));
  const small = lands.filter((l) => l.length < most && l.length > 260);
  if (
    small.length ||
    !putHomes(m, d, { most: 0.18 * N + 8, spread: m.players > 4 ? 21 : 14 }, true)
  ) {
    return null;
  }
  return { drawing: d, isles, sea: false, joined: true };
}

/** The angle of a direction, from its two parts. */
function headingOf(u: number, v: number): number {
  // turning towards it in small steps needs no table of angles
  let a = 0;
  for (let step = Math.PI / 2, k = 0; k < 24; k++, step /= 2) {
    const better = [a + step, a - step].find(
      (b) => u * cos(b) + v * sin(b) > u * cos(a) + v * sin(a),
    );
    a = better ?? a;
  }
  return a;
}

/** Where one can wade through: at narrow places, a good way apart. */
export function placeFords(m: Draft, line: readonly Disc[], lakes: readonly number[]): number[] {
  const { N, R } = m;
  const edge = 0.09 * N;
  const inner = line
    .map((p, s) => [p, s] as const)
    .filter(([p]) => Math.min(p.x, p.z, N - p.x, N - p.z) > edge);
  if (!inner.length) {
    return [];
  }
  const first = inner[0][1];
  const last = inner[inner.length - 1][1];
  const n = Math.max(m.players > 3 ? 3 : 2, Math.round((last - first) / (62 + R() * 34)));
  const out: number[] = [];
  for (let k = 0; k < n; k++) {
    const s = first + ((k + 0.5 + (R() - 0.5) * 0.45) / n) * (last - first);
    let best = -1;
    let r = 1e9;
    for (let q = Math.round(s - 13); q <= s + 13; q++) {
      const p = line[q];
      if (p && q >= first && q <= last && p.r < r && lakes.every((l) => Math.abs(l - q) > 9)) {
        r = p.r;
        best = q;
      }
    }
    if (best >= 0) {
      out.push(best);
    }
  }
  return out;
}
