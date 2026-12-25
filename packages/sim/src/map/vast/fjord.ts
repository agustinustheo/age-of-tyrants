// Frostfjord: the sea reaches far into the land with arms that branch and narrow. It comes from one side, or
// through a long sound, or it goes all the way through, and sometimes it is a lake with arms on all sides.
import { cos, hypot, sin } from '../../exact.ts';
import type { Disc, Draft } from '../types.ts';
import type { Drawing } from './coast.ts';
import { blank, middleOf, patches, tidy } from './coast.ts';
import { putHomes } from './onland.ts';
import { placeFords } from './river.ts';
import type { Isle, Sketch } from './sketch.ts';
import { Cut, coastNoise, winding } from './strokes.ts';
import { distanceTo } from './walks.ts';

type Plan = 'coast' | 'sound' | 'lake' | 'strait';
const PLANS: readonly Plan[] = [
  'coast',
  'coast',
  'coast',
  'sound',
  'sound',
  'sound',
  'lake',
  'lake',
  'strait',
  'strait',
];
/** The most of the map that is under water, and the largest piece of land that may come off. */
const MOST = 0.42;
const PIECE = 0.05;
/** Tiles that the water may rise over what was drawn. */
const RISES = 5;

export function sketchFjord(m: Draft, fate: number): Sketch | null {
  const { N, R } = m;
  const c = N / 2;
  const scale = N / 187;
  const plan = PLANS[Math.floor(fate * PLANS.length)];
  const cut = new Cut(N, 9);
  const seas: { a: number; b: number; d: number }[] = [];
  const edge = (x: number, z: number) => Math.min(x, z, N - x, N - z);

  /** An arm of the sea with its own arms. It ends before it cuts the land in two, but not in its first `sure` tiles. */
  const arm = (
    from: { x: number; z: number },
    heading: number,
    long: number,
    wide: number,
    forks: number,
    end = 0.13 * N,
    sure = wide + 14 * scale,
  ) => {
    const old = cut.off.slice();
    const line: Disc[] = winding(
      R,
      from,
      heading,
      long,
      { swing: 0.3 + R() * 0.45, long: (48 + R() * 50) * scale },
      (s) => wide * (1 - 0.62 * (s / long)) * (0.85 + m.F(s * 0.06, wide * 9, 2) * 0.35),
      (x, z, s) =>
        s > sure &&
        (edge(x, z) < end ||
          old[Math.round(z) * N + Math.round(x)] < 7 ||
          seas.some((q) => q.d - q.a * (x - c) - q.b * (z - c) < 12)),
    );
    cut.line(line);
    for (let k = 0; k < forks; k++) {
      const s = Math.floor(line.length * (0.25 + ((k + R()) / forks) * 0.55));
      const at = line[s];
      if (at && line.length > 40) {
        const side = (k + (R() < 0.5 ? 1 : 0)) % 2 ? 1 : -1;
        arm(
          at,
          heading + side * (0.8 + R() * 0.7),
          long * (0.28 + R() * 0.25),
          at.r * (0.75 + R() * 0.15),
          0,
          0.1 * N,
        );
      }
    }
  };

  const wide = (7 + R() * 3.4) * scale;
  let through: Disc[] = [];
  if (plan === 'coast') {
    const heading = R() * Math.PI * 2;
    const sea = { a: cos(heading), b: sin(heading), d: N * (0.21 + R() * 0.12) };
    seas.push(sea);
    const arms = 3 + Math.floor(R() * 2.4);
    for (let i = 0; i < arms; i++) {
      const along = ((i + 0.25 + R() * 0.5) / arms - 0.5) * N * 0.95;
      const from = { x: c + sea.a * sea.d - sea.b * along, z: c + sea.b * sea.d + sea.a * along };
      if (edge(from.x, from.z) > 0.05 * N) {
        const inland = heading + Math.PI + (R() - 0.5) * 0.7 - (along / N) * 0.5;
        arm(from, inland, N * (0.28 + R() * 0.42), wide, Math.floor(R() * 2.4));
      }
    }
  } else if (plan === 'sound' || plan === 'strait') {
    const heading = R() * Math.PI * 2;
    const aside = (R() - 0.5) * 0.34 * N;
    let from = { x: c - sin(heading) * aside, z: c + cos(heading) * aside };
    while (edge(from.x, from.z) > -8) {
      from = { x: from.x - cos(heading), z: from.z - sin(heading) };
    }
    const forks = 3 + Math.floor(R() * 3);
    if (plan === 'sound') {
      arm(from, heading, N * (0.95 + R() * 0.3), wide * 1.6, forks, 0.17 * N, 0.4 * N);
    } else {
      // from sea to sea, wide at both ends, with shallows at the narrows
      const long = 60 + R() * 50;
      const rough = R() * 900;
      through = winding(
        R,
        from,
        heading,
        N * 2,
        { swing: 0.5 + R() * 0.5, long: long * scale },
        (s) => wide * (0.75 + m.F(s * 0.03 + rough, 1, 2) * 0.9),
        (x, z, s) => s > 40 && edge(x, z) < -8,
      );
      const end = through.at(-1);
      if (!end || edge(end.x, end.z) > -7) {
        return null;
      }
      through.forEach(
        (p, s) =>
          (p.r += wide * 1.3 * Math.max(0, 1 - Math.min(s, through.length - s) / (0.24 * N))),
      );
      cut.line(through);
      for (let k = 0; k < forks; k++) {
        const at = through[Math.floor(through.length * (0.2 + ((k + R()) / forks) * 0.6))];
        const side = k % 2 ? 1 : -1;
        arm(
          at,
          heading + side * (0.9 + R() * 0.7),
          N * (0.16 + R() * 0.24),
          wide * 0.8,
          0,
          0.1 * N,
        );
      }
    }
  } else {
    const at = { x: c + (R() - 0.5) * 0.26 * N, z: c + (R() - 0.5) * 0.26 * N };
    const r = N * (0.085 + R() * 0.055);
    const turn = R() * 7;
    cut.line([
      { ...at, r },
      { x: at.x + cos(turn) * r * 1.1, z: at.z + sin(turn) * r * 1.1, r: r * 0.7 },
    ]);
    const arms = 3 + Math.floor(R() * 3);
    for (let i = 0; i < arms; i++) {
      const h = turn + ((i + R() * 0.6) / arms) * Math.PI * 2;
      const from = { x: at.x + cos(h) * r * 0.6, z: at.z + sin(h) * r * 0.6 };
      const long = r + N * (0.1 + R() * 0.3);
      arm(from, h, long, wide, R() < 0.5 ? 1 : 0);
    }
  }

  const fords = through.length ? placeFords(m, through, []) : [];
  const d = blank(N);
  const noise = coastNoise(m, R() * 900);
  const above = new Float32Array(N * N);
  const shares = Array.from({ length: RISES * 4 + 1 }, () => 0);
  for (let i = 0; i < N * N; i++) {
    const x = i % N;
    const z = (i / N) | 0;
    let w = cut.off[i];
    for (const s of seas) {
      // a wavy coast: the straight line is only where it began
      w = Math.min(w, s.d - s.a * (x - c) - s.b * (z - c) + noise(x, z, 0.03, 2) * 34);
    }
    above[i] = w + noise(x, z, 0.08, 3) * 9;
    const rise = Math.max(0, Math.ceil(above[i] * 4));
    if (rise < shares.length) {
      shares[rise] += 1 / (N * N);
    }
  }
  // the sea rises until there is room for a fleet
  const least = 0.13 + R() * 0.06;
  let level = 0;
  for (let share = shares[0]; share < least; share += shares[level]) {
    level++;
    if (level >= shares.length) {
      return null;
    }
  }
  if (shares[0] > MOST) {
    return null;
  }
  for (let i = 0; i < N * N; i++) {
    if (above[i] < level / 4) {
      d.wet[i] = 1;
      // the line all the way through was cut first
      if (cut.near[i] < through.length && fords.some((f) => Math.abs(cut.near[i] - f) < 3.6)) {
        d.ford[i] = 1;
      }
    }
  }
  tidy(N, d, 90, 25);
  // a piece that has come off is an island, unless it is a large one
  const lands = patches(N, (i) => !d.wet[i] || !!d.ford[i]).sort((a, b) => b.length - a.length);
  if (lands[1]?.length > PIECE * N * N) {
    return null;
  }
  if (
    !putHomes(
      m,
      d,
      { most: (m.players > 4 ? 0.25 : 0.18) * N + 8, spread: m.players > 4 ? 0.14 * N : 15 },
      true,
    )
  ) {
    return null;
  }
  const isles = lands
    .slice(1)
    .filter((l) => l.length > 60)
    .map((l): Isle => ({ ...middleOf(N, l), r: Math.sqrt(l.length / Math.PI), rank: 'middle' }));
  return { drawing: d, isles: [...isles, ...skerries(m, d, isles)], sea: false, joined: true };
}

/** Islands where the water is wide enough to sail around them. */
function skerries(m: Draft, d: Drawing, others: readonly Isle[]): Isle[] {
  const { N, R } = m;
  const out: Isle[] = [];
  const wanted = 1 + Math.floor(R() * 3.5);
  const rough = R() * 900;
  const off = distanceTo(N, (i) => !d.wet[i]);
  for (let k = 0; k < 500 && out.length < wanted; k++) {
    const x = Math.floor(R() * N);
    const z = Math.floor(R() * N);
    const r = Math.min(N * (0.022 + R() * 0.022), off[z * N + x] - 5.5);
    if (
      r < 3.2 ||
      Math.min(x, z, N - x, N - z) < r + 5 ||
      [...out, ...others].some((e) => hypot(e.x - x, e.z - z) < e.r + r + 8)
    ) {
      continue;
    }
    out.push({ x, z, r, rank: 'middle' });
    const b = Math.ceil(r + 3);
    for (let v = -b; v <= b; v++) {
      for (let u = -b; u <= b; u++) {
        if (hypot(u, v) < r + (m.F((x + u) * 0.16 + rough, (z + v) * 0.16, 2) - 0.5) * 6) {
          d.wet[(z + v) * N + x + u] = 0;
        }
      }
    }
  }
  return out;
}
