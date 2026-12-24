// Painted skins. The dinosaurs are simple shapes; their depth comes from a 2D painting wrapped
// around them. The model is flattened into a side, a top and a front view, each view is painted
// (markings, muscle shading, wrinkles, creases, speckle) and the shader wraps the three together.

// one flattened view: u and v are the picture axes, d the axis towards the painter
import { clamp } from '../shape/noise.ts';
import type { FlatHide, Vec } from '../shape/types.ts';
import type { Picture } from './sheet.ts';

function flatten(
  H: Shape,
  w: number,
  h: number,
  uv: (P: number[], i: number) => [number, number],
  depth: (P: number[], i: number) => number,
  face: (N: number[], a: number, b: number, c: number) => number,
): View {
  const n = w * h;
  const Z = new Float32Array(n).fill(-1e9);
  const I = new Int32Array(n).fill(-1);
  const B = new Float32Array(n * 3);
  const { P, N, T } = H;
  for (let t = 0; t < T.length; t += 3) {
    const a = T[t];
    const b = T[t + 1];
    const c = T[t + 2];
    if (face(N, a, b, c) <= 0) {
      continue;
    }
    const [ax, ay] = uv(P, a);
    const [bx, by] = uv(P, b);
    const [cx, cy] = uv(P, c);
    const D = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
    if (Math.abs(D) < 1e-6) {
      continue;
    }
    const za = depth(P, a);
    const zb = depth(P, b);
    const zc = depth(P, c);
    const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx) - 0.5));
    const x1 = Math.min(w - 1, Math.ceil(Math.max(ax, bx, cx) + 0.5));
    const y0 = Math.max(0, Math.floor(Math.min(ay, by, cy) - 0.5));
    const y1 = Math.min(h - 1, Math.ceil(Math.max(ay, by, cy) + 0.5));
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const q = ((bx - ax) * (y - ay) - (x - ax) * (by - ay)) / D;
        const r = ((x - ax) * (cy - ay) - (cx - ax) * (y - ay)) / D;
        const p = 1 - q - r;
        if (p < -0.02 || q < -0.02 || r < -0.02) {
          continue;
        }
        const z = p * za + r * zb + q * zc;
        const i = y * w + x;
        if (z > Z[i]) {
          Z[i] = z;
          I[i] = t;
          B[i * 3] = p;
          B[i * 3 + 1] = r;
          B[i * 3 + 2] = q;
        }
      }
    }
  }
  return { Z, I, B, w, h };
}

// mean height of the painted neighbours, by running sums
function blur(V: View, r: number): Float32Array {
  const { Z, I, w, h } = V;
  const A = new Float32Array(w * h);
  const C = new Float32Array(w * h);
  const A2 = new Float32Array(w * h);
  const C2 = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    let s = 0;
    let c = 0;
    const at = (x: number): boolean => x >= 0 && x < w && I[y * w + x] >= 0;
    for (let x = -r; x < w; x++) {
      if (at(x + r)) {
        s += Z[y * w + x + r];
        c++;
      }
      if (at(x - r - 1)) {
        s -= Z[y * w + x - r - 1];
        c--;
      }
      if (x >= 0) {
        A[y * w + x] = s;
        C[y * w + x] = c;
      }
    }
  }
  for (let x = 0; x < w; x++) {
    let s = 0;
    let c = 0;
    for (let y = -r; y < h; y++) {
      if (y + r < h) {
        s += A[(y + r) * w + x];
        c += C[(y + r) * w + x];
      }
      if (y - r - 1 >= 0) {
        s -= A[(y - r - 1) * w + x];
        c -= C[(y - r - 1) * w + x];
      }
      if (y >= 0) {
        A2[y * w + x] = s;
        C2[y * w + x] = c;
      }
    }
  }
  for (let i = 0; i < A2.length; i++) {
    A2[i] /= C2[i] || 1;
  }
  return A2;
}

const enc = (v: number): number => {
  v = clamp(v, 0, 1);
  return (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055) * 255;
};

export function paintSkin(H: FlatHide): SkinPicture {
  const { P, N, C, tag, paint } = H;
  const n = P.length / 3;
  let x1 = 0;
  let y0 = 1e9;
  let y1 = -1e9;
  let z0 = 1e9;
  let z1 = -1e9;
  for (let i = 0; i < n; i++) {
    x1 = Math.max(x1, Math.abs(P[i * 3]));
    y0 = Math.min(y0, P[i * 3 + 1]);
    y1 = Math.max(y1, P[i * 3 + 1]);
    z0 = Math.min(z0, P[i * 3 + 2]);
    z1 = Math.max(z1, P[i * 3 + 2]);
  }
  const g = 3;
  const D = 640 / Math.max(z1 - z0, y1 - y0);
  const L = Math.ceil((z1 - z0) * D) + 2 * g;
  const Hh = Math.ceil((y1 - y0) * D) + 2 * g;
  const Wd = Math.ceil(x1 * D) + 2 * g;
  const W = L + Wd;
  const Ht = Hh + Wd;
  const out = new Uint8Array(W * Ht * 4);
  const S = 1 / H.s;
  const zu = (i: number): number => (P[i * 3 + 2] - z0) * D + g;
  const yu = (i: number): number => (P[i * 3 + 1] - y0) * D + g;
  const xu = (i: number): number => Math.max(0, P[i * 3]) * D + g;
  const sum = (N: number[], a: number, b: number, c: number, k: number): number =>
    N[a * 3 + k] + N[b * 3 + k] + N[c * 3 + k];
  const half = H.T.filter((_, i, T) => {
    const t = i - (i % 3);
    return Math.max(P[T[t] * 3], P[T[t + 1] * 3], P[T[t + 2] * 3]) > 0;
  });
  const h2 = { ...H, T: half };
  const views: [number, number, View, (v: number) => number][] = [
    [
      0,
      0,
      flatten(
        h2,
        L,
        Hh,
        (_, i) => [zu(i), yu(i)],
        (_, i) => P[i * 3],
        (N, a, b, c) => sum(N, a, b, c, 0),
      ),
      (v) => v / x1,
    ],
    [
      0,
      Hh,
      flatten(
        h2,
        L,
        Wd,
        (_, i) => [zu(i), xu(i)],
        (_, i) => P[i * 3 + 1],
        (N, a, b, c) => sum(N, a, b, c, 1),
      ),
      (v) => (v - y0) / (y1 - y0),
    ],
    [
      L,
      0,
      flatten(
        h2,
        Wd,
        Hh,
        (_, i) => [xu(i), yu(i)],
        (_, i) => P[i * 3 + 2],
        (N, a, b, c) => sum(N, a, b, c, 2),
      ),
      (v) => (v - z0) / (z1 - z0),
    ],
  ];
  for (const [ox, oy, V, al] of views) {
    const { w, h, Z, I, B } = V;
    const r = [0.007, 0.018, 0.045].map((k) => Math.max(2, Math.round(k * 640)));
    const bl = r.map((q) => blur(V, q));
    const done = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        const t = I[i];
        if (t < 0) {
          continue;
        }
        const T = half;
        const k = [T[t], T[t + 1], T[t + 2]];
        const b = [B[i * 3], B[i * 3 + 1], B[i * 3 + 2]];
        const mixv = (A: number[], st: number, o: number): number =>
          A[k[0] * st + o] * b[0] + A[k[1] * st + o] * b[1] + A[k[2] * st + o] * b[2];
        const m = b[0] > b[1] ? (b[0] > b[2] ? 0 : 2) : b[1] > b[2] ? 1 : 2;
        let nx = mixv(N, 3, 0);
        let ny = mixv(N, 3, 1);
        let nz = mixv(N, 3, 2);
        const l = Math.hypot(nx, ny, nz) || 1;
        nx /= l;
        ny /= l;
        nz /= l;
        // hollows go dark and raised muscle goes light, at three brush sizes
        const c1 = clamp(((bl[0][i] - Z[i]) * D) / r[0], -1, 1);
        const c2 = clamp(((bl[1][i] - Z[i]) * D) / r[1], -1, 1);
        const c3 = clamp(((bl[2][i] - Z[i]) * D) / r[2], -1, 1);
        const cav = c1 * 0.9 + c2 * 0.75 + c3 * 0.4;
        const sk = {
          tag: tag[k[m]],
          cw: mixv(C, 5, 3),
          c: [mixv(C, 5, 0), mixv(C, 5, 1), mixv(C, 5, 2)],
        };
        const ao = mixv(C, 5, 4);
        const c = paint(
          mixv(P, 3, 0) * S,
          (mixv(P, 3, 1) - H.y) * S,
          (mixv(P, 3, 2) - H.z) * S,
          nx,
          ny,
          nz,
          sk,
          ao,
          cav,
        );
        const o = ((oy + y) * W + ox + x) * 4;
        const s = 0.42 + 0.58 * Math.pow(ao, 0.7);
        for (let q = 0; q < 3; q++) {
          out[o + q] = enc(c[q] * s);
        }
        out[o + 3] = clamp(al(Z[i]), 0, 1) * 255;
        done[i] = 1;
      }
    }
    // bleed the paint past the outline so edges never pick up blank canvas
    for (let e = 0; e < 3; e++) {
      const add: [number, number, number][] = [];
      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = y * w + x;
          if (done[i]) {
            continue;
          }
          for (const [a, b] of [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
          ]) {
            const u = x + a;
            const v = y + b;
            if (u < 0 || v < 0 || u >= w || v >= h || !done[v * w + u]) {
              continue;
            }
            add.push([i, ((oy + y) * W + ox + x) * 4, ((oy + v) * W + ox + u) * 4]);
            break;
          }
        }
      }
      for (const [i, o, f] of add) {
        done[i] = 1;
        for (let q = 0; q < 4; q++) {
          out[o + q] = out[f + q];
        }
      }
    }
  }
  return {
    px: out,
    o: [H.x, y0 - g / D, z0 - g / D, D],
    s: [L, Hh, 1 / W, 1 / Ht],
    r: [x1, y1 - y0, z1 - z0, 1],
    w: W,
    h: Ht,
  };
}

/** A painted skin: the picture, and where it lies on the animal. */
export interface SkinPicture extends Picture {
  o: Vec;
  s: Vec;
  r: Vec;
}
interface View {
  Z: Float32Array;
  I: Int32Array;
  B: Float32Array;
  w: number;
  h: number;
}
type Shape = Pick<FlatHide, 'P' | 'N' | 'T'>;
