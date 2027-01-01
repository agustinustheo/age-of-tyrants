// How much room each frame of a sprite needs, and where it goes on the sheet.
import type { ModelGeometry } from '@tyrants/models';
import { A } from '@tyrants/models';
import { PPU, RIGHT, SHX, SHZ, UP } from '../projection.ts';

/** One picture of a model. */
export interface Frame {
  yaw?: number;
  roll?: number;
  pitch?: number;
  /** Height above the ground. */
  y?: number;
  /** Place in the walk or wing beat, how much it moves, and how far into a swing it is. */
  phase?: number;
  move?: number;
  atk?: number;
  /** Tools in hand. */
  vr?: number;
  /** Seconds, for what turns or waves. */
  time?: number;
  s?: number;
  sy?: number;
  /** Only the part below this height, for a building under construction. */
  clip?: number;
  /** Shows an earlier frame again. */
  as?: number;
  /** Draws the second model too, changed like this. */
  extra?: { s: number; sy: number; clip: number };
}
export interface BakeOptions {
  /** Room around the picture, in tiles. */
  margin?: number;
  shadow?: boolean;
  /** Its wings move, so every frame has its own outline. */
  flap?: boolean;
  /** Its variants are poses, so every frame only has the room of its own. */
  poses?: boolean;
  /** It reaches below the ground. */
  deep?: boolean;
  /** It has leaves. */
  leaf?: boolean;
  /** Pixels for each pixel of a sheet at its normal size. */
  scale?: number;
}
/** Width, height and anchor of a frame, in pixels. */
export interface Box {
  w: number;
  h: number;
  ax: number;
  ay: number;
}
export interface Row {
  x: number;
  y: number;
  h: number;
  /** Frames in it, with their x. */
  L: [frame: number, x: number][];
}
export interface Packed {
  W: number;
  H: number;
  rows: Row[];
  /** For the shader: the rectangle of every frame, then its anchor. */
  tab: Float32Array<ArrayBuffer>;
}

const dot = (a: readonly number[], x: number, y: number, z: number) =>
  a[0] * x + a[1] * y + a[2] * z;

// vertex positions with the wings turned as the shader turns them at this point of the beat
const flapped = (g: ModelGeometry, ph: number) => {
  const { position, aA, aB, aX } = g.attributes;
  const Q = position.array.slice();
  const aAarr = aA.array;
  const aBarr = aB.array;
  const aXarr = aX.array;
  const up = Math.sin(ph) * 0.5 + 0.12;
  const tip = Math.sin(ph - 1) * 0.55;
  const turn: Record<number, number> = {
    [A.WINGL]: up,
    [A.WINGR]: -up,
    [A.TIPL]: tip,
    [A.TIPR]: -tip,
  };
  for (let i = 0; i < position.count; i++) {
    const i3 = i * 3;
    const i4 = i * 4;
    const wA = aXarr[i4];
    const tA = wA ? turn[Math.round(aAarr[i4 + 3])] : 0;
    if (tA) {
      const c = Math.cos(tA * wA);
      const q = Math.sin(tA * wA);
      const px = aAarr[i4];
      const py = aAarr[i4 + 1];
      const x = Q[i3] - px;
      const y = Q[i3 + 1] - py;
      Q[i3] = px + x * c - y * q;
      Q[i3 + 1] = py + x * q + y * c;
    }
    const wB = aXarr[i4 + 1];
    const tB = wB ? turn[Math.round(aBarr[i4 + 3])] : 0;
    if (tB) {
      const c = Math.cos(tB * wB);
      const q = Math.sin(tB * wB);
      const px = aBarr[i4];
      const py = aBarr[i4 + 1];
      const x = Q[i3] - px;
      const y = Q[i3 + 1] - py;
      Q[i3] = px + x * c - y * q;
      Q[i3 + 1] = py + x * q + y * c;
    }
  }
  return Q;
};

/** Where the corners of one variant begin and end. They lie together. */
function cornersOf(g: ModelGeometry, vr: number): [from: number, to: number] {
  const { array } = g.attributes.aV;
  let a = 0;
  while (a < array.length && array[a] !== vr) {
    a += 2;
  }
  let b = a;
  while (b < array.length && array[b] === vr) {
    b += 2;
  }
  return [(a / 2) * 3, (b / 2) * 3];
}

/** Every frame keeps only the room its pose needs. */
export function measure(geos: ModelGeometry[], frames: Frame[], o: BakeOptions): Box[] {
  const P1 = PPU * (o.scale ?? 1);
  const pad = 2 + Math.ceil((o.margin ?? 0.08) * P1);
  const memo: Record<string, Box> = {};
  const flapMemo = o.flap
    ? geos.map(() => new Map<number, Float32Array | ArrayLike<number>>())
    : null;
  const hull = (f: Frame): Box => {
    const key = [
      f.yaw || 0,
      f.roll || 0,
      f.y || 0,
      f.extra ? 1 : 0,
      o.flap ? f.phase || 0 : 0,
      o.poses ? f.vr || 0 : 0,
    ].join();
    if (memo[key]) {
      return memo[key];
    }
    let x0 = 1e9;
    let x1 = -1e9;
    let y0 = 1e9;
    let y1 = -1e9;
    for (let gi = 0; gi < geos.length; gi++) {
      if (gi && !f.extra) {
        continue;
      }
      let P: ArrayLike<number>;
      if (flapMemo) {
        const ph = f.phase || 0;
        const cache = flapMemo[gi];
        let hit = cache.get(ph);
        if (!hit) {
          hit = flapped(geos[gi], ph);
          cache.set(ph, hit);
        }
        P = hit;
      } else {
        P = geos[gi].attributes.position.array;
      }
      const extra = gi ? f.extra : undefined;
      const s = (gi ? extra?.s : f.s) || 1;
      const sy = extra?.sy || 1;
      const cy = Math.cos(f.yaw || 0);
      const q = Math.sin(f.yaw || 0);
      const cr = Math.cos(f.roll || 0);
      const sr = Math.sin(f.roll || 0);
      const [from, to] = o.poses ? cornersOf(geos[gi], f.vr || 0) : [0, P.length];
      // A pose is exact: count every corner, and little room is needed beside it. So is a scaffold, which has few.
      const step = o.poses || gi ? 3 : 9;
      for (let i = from; i < to; i += step) {
        const a = P[i] * s;
        const b = P[i + 1] * s * sy;
        const z = P[i + 2] * s;
        const u = a * cr - b * sr;
        const y = a * sr + b * cr + (f.y || 0);
        const X = u * cy + z * q;
        const Z = -u * q + z * cy;
        if (y < -0.9 && !o.deep && !o.flap) {
          continue;
        }
        const r = dot(RIGHT, X, y, Z);
        const v = dot(UP, X, y, Z);
        x0 = Math.min(x0, r);
        x1 = Math.max(x1, r);
        y0 = Math.min(y0, v);
        y1 = Math.max(y1, v);
        if (o.shadow !== false && y > 0) {
          const A = X + SHX * y;
          const B = Z + SHZ * y;
          const r2 = dot(RIGHT, A, 0, B);
          const v2 = dot(UP, A, 0, B);
          x0 = Math.min(x0, r2);
          x1 = Math.max(x1, r2);
          y0 = Math.min(y0, v2);
          y1 = Math.max(y1, v2);
        }
      }
    }
    return (memo[key] = {
      w: Math.ceil((x1 - x0) * P1) + pad * 2,
      h: Math.ceil((y1 - y0) * P1) + pad * 2,
      ax: Math.round(-x0 * P1) + pad,
      ay: Math.round(-y0 * P1) + pad,
    });
  };
  return frames.map(hull);
}

/** Whether both the destination sheet and its 2x supersampled row fit inside the GPU limit. */
export const fitsTex = (p: Packed, maxTex: number): boolean =>
  p.W * 2 <= maxTex && p.H <= maxTex && (p.rows[0]?.h ?? 0) * 2 <= maxTex;

/** Shelf packing, tallest first. */
export function pack(frames: Frame[], box: Box[], maxWidth = 4096): Packed {
  const n = frames.length;
  const order = box
    .map((_, i) => i)
    .filter((i) => frames[i].as === undefined)
    .sort((a, b) => box[b].h - box[a].h || a - b);
  const area = order.reduce((t, i) => t + box[i].w * box[i].h, 0);
  const lim = Math.min(
    maxWidth,
    Math.max(256, ...box.map((b) => b.w), Math.ceil(Math.sqrt(area) * 1.15)),
  );
  const rows: Row[] = [];
  let row: Row | null = null;
  let W = 0;
  let H = 0;
  for (const i of order) {
    if (!row || row.x + box[i].w > lim) {
      row = { x: 0, y: H, h: box[i].h, L: [] };
      rows.push(row);
      H += row.h;
    }
    row.L.push([i, row.x]);
    row.x += box[i].w;
    W = Math.max(W, row.x);
  }
  const tab = new Float32Array(n * 2 * 4);
  for (const r of rows) {
    for (const [i, x] of r.L) {
      tab.set([x, r.y, box[i].w, box[i].h], i * 4);
      tab.set([box[i].ax, box[i].ay, 0, 0], (n + i) * 4);
    }
  }
  frames.forEach((f, i) => {
    if (f.as !== undefined) {
      for (const o of [0, n * 4]) {
        tab.copyWithin(o + i * 4, o + f.as * 4, o + f.as * 4 + 4);
      }
    }
  });
  return { W, H, rows, tab };
}
