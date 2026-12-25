// Golden Steppe and Dune Sea: hardly any water, and what there is lies where everyone gets to it about as fast. The land
// gets its looks from the beds of dry rivers, ridges, rocky ground and how the trees stand.
import { cos, hypot, sin } from '../../exact.ts';
import type { Point } from '../../types.ts';
import type { Disc, Draft } from '../types.ts';
import type { Drawing } from './coast.ts';
import { blank, tidy } from './coast.ts';
import { putHomes } from './onland.ts';
import type { Sketch } from './sketch.ts';
import { Cut, winding } from './strokes.ts';
import { distanceTo } from './walks.ts';

const never = () => false;
/** Tiles from a home to the middle of a pond that is dug for it, at least. */
const WELL = 26;
/** Tiles more to the water than someone else that nobody has to accept. */
const UNEVEN = 16;

export function sketchDry(m: Draft, fate: number): Sketch | null {
  const { N, R } = m;
  const dunes = m.kind === 'dunes';
  const scale = N / 187;
  const cut = new Cut(N);
  const crowd = m.players > 3 ? 1.2 : 0;
  const waters = Math.floor(dunes ? fate * 2.8 : 0.7 + crowd / 2 + fate * (2.6 + crowd / 2));
  const lakes: Disc[] = [];
  for (let k = 0; k < waters * 30 && lakes.length < waters; k++) {
    const at = { x: N * (0.1 + R() * 0.8), z: N * (0.1 + R() * 0.8) };
    if (lakes.every((l) => hypot(l.x - at.x, l.z - at.z) >= 0.27 * N)) {
      lakes.push({ ...at, r: digPond(m, cut, at, dunes) });
    }
  }
  const d = blank(N);
  d.steep = true;
  const rough = R() * 900;
  const fill = () => {
    for (let i = 0; i < N * N; i++) {
      if (cut.off[i] + (m.F((i % N) * 0.11 + rough, ((i / N) | 0) * 0.11, 3) - 0.5) * 7 < 0) {
        d.wet[i] = 1;
      }
    }
    tidy(N, d, 26, 12);
  };
  fill();
  const water = d.wet.includes(1);
  const near = { most: 0.6 * N, spread: (m.players > 4 ? 0.24 : 0.15) * N };
  if (!putHomes(m, d, water ? near : undefined)) {
    return null;
  }
  // whoever has much further to go than the others gets another pond
  const wells = Math.floor(m.players / 2);
  for (let k = 0; water && k < wells && evenOut(m, d, cut, dunes); k++) {
    fill();
  }

  // beds of rivers that are gone
  const beds = new Cut(N, 5);
  const wadis = Math.floor(R() * (dunes ? 3.4 : 2.6));
  for (let k = 0; k < wadis; k++) {
    const a = R() * Math.PI * 2;
    const from = {
      x: N * (0.5 - cos(a) * 0.72 + (R() - 0.5) * 0.5),
      z: N * (0.5 - sin(a) * 0.72 + (R() - 0.5) * 0.5),
    };
    const wide = (1.5 + R() * 2) * Math.sqrt(scale);
    beds.line(
      winding(
        R,
        from,
        a,
        N * (0.5 + R()),
        { swing: 0.4 + R() * 0.8, long: 50 + R() * 70 },
        (s) => wide * (0.6 + m.F(s * 0.05, k * 7, 2)),
        never,
      ).filter((p) => p.x > -9 && p.z > -9 && p.x < N + 9 && p.z < N + 9),
    );
  }
  // ridges and rocky ground
  const ridges = new Cut(N, 8);
  const rows = Math.floor(R() * (dunes ? 2.5 : 3.6));
  for (let k = 0; k < rows; k++) {
    const from = { x: N * (0.1 + R() * 0.8), z: N * (0.1 + R() * 0.8) };
    ridges.line(
      winding(
        R,
        from,
        R() * 7,
        N * (0.14 + R() * 0.3),
        { swing: 0.5, long: 70 },
        () => 0.8 + R() * 2.4,
        never,
      ).filter((p) => p.x > 0 && p.z > 0 && p.x < N && p.z < N),
    );
  }
  for (let i = 0; i < N * N; i++) {
    const x = i % N;
    const z = (i / N) | 0;
    const n = (m.F(x * 0.14, z * 0.14 + rough, 2) - 0.5) * 3;
    const bed = beds.off[i] + n;
    if (bed < 0 && !dunes && m.F(x * 0.09 + rough, z * 0.09, 2) > 0.42 - bed * 0.05) {
      d.bare[i] = 2;
    } else if (bed < 1.4 || ridges.off[i] + n * 1.6 < 1) {
      d.bare[i] = 1;
    }
  }
  // the wind has put the sand in rows
  const wind = R() * Math.PI;
  const wave = 13 + R() * 15;
  const high = dunes ? 0.7 + R() * 1.1 : 0;
  const at = (x: number, z: number) =>
    Math.min(N - 1, Math.round(z)) * N + Math.min(N - 1, Math.round(x));
  return {
    drawing: d,
    isles: [],
    sea: false,
    joined: true,
    rise: (x, z) => {
      const i = at(x, z);
      const ridge = Math.max(0, Math.min(1, (5 - ridges.off[i]) / 5)) * 1.7;
      const warp = (m.G(x * 0.03, z * 0.03, 2) - 0.5) * 60;
      const sand =
        high &&
        Math.max(0, sin(((x * cos(wind) + z * sin(wind) + warp) / wave) * Math.PI * 2)) * high;
      const bed = Math.max(0, Math.min(1, (beds.off[i] + 1) / 5));
      return Math.max(ridge, sand) * bed;
    },
    woods: (x, z) => {
      const i = at(x, z);
      const b = beds.off[i];
      return b < 0.8 || ridges.off[i] < 0 ? -1 : b < 4 ? 0.09 : 0;
    },
  };
}

/** Cuts a pond into the ground, and returns about how wide it is. */
function digPond(m: Draft, cut: Cut, at: Point, small: boolean): number {
  const { R } = m;
  const r = (small ? 3 + R() * 2.6 : 3.2 + R() * 5) * Math.sqrt(m.N / 187);
  if (R() < 0.4) {
    // a long mere, straight or bent like a sickle
    const long = r * (3 + R() * (small ? 2.5 : 5));
    const bends = { swing: R() * 0.8, long: 40 + R() * 30, turn: (R() - 0.5) * 9 };
    const width = (s: number) => r * 0.75 * (1.1 - Math.abs(s / long - 0.45));
    cut.line(winding(R, at, R() * 7, long, bends, width, never));
    return r;
  }
  // several basins that ran together
  const n = 2 + Math.floor(R() * 3);
  cut.line(
    Array.from({ length: n }, (_, i) => {
      const a = R() * 7;
      const e = i ? r * (0.7 + R() * 0.8) : 0;
      return { x: at.x + cos(a) * e, z: at.z + sin(a) * e, r: r * (i ? 0.45 + R() * 0.5 : 0.8) };
    }),
  );
  return r;
}

/** Digs one more pond for the player who has the longest way to water, if that is much longer than the shortest. */
function evenOut(m: Draft, d: Drawing, cut: Cut, small: boolean): boolean {
  const { N, R } = m;
  const wet = distanceTo(N, (i) => !!d.wet[i]);
  const ways = m.starts.map((s) => wet[s.z * N + s.x]);
  const least = Math.max(WELL, Math.min(...ways));
  const most = Math.max(...ways);
  if (most < least + UNEVEN) {
    return false;
  }
  const s = m.starts[ways.indexOf(most)];
  for (let k = 0; k < 40; k++) {
    const a = R() * Math.PI * 2;
    const far = least + R() * UNEVEN;
    const at = { x: s.x + cos(a) * far, z: s.z + sin(a) * far };
    const edge = Math.min(at.x, at.z, N - at.x, N - at.z);
    const others = m.starts.every((o) => o === s || hypot(o.x - at.x, o.z - at.z) > least);
    if (edge > 14 && others && wet[Math.round(at.z) * N + Math.round(at.x)] > 24) {
      digPond(m, cut, at, small);
      return true;
    }
  }
  return false;
}
