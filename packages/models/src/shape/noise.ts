// Smooth steps, noise and curves.
import type { Vec } from './types.ts';

export const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);

export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

export const smooth = (a: number, b: number, v: number): number => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

const RND = new Float32Array(4096);
{
  let s = 1234567;
  for (let i = 0; i < 4096; i++) {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    RND[i] = s / 4294967296;
  }
}
export const noise = (x: number, y: number, z: number): number => {
  const i = Math.floor(x);
  const j = Math.floor(y);
  const k = Math.floor(z);
  let u = x - i;
  let v = y - j;
  let w = z - k;
  u = u * u * (3 - 2 * u);
  v = v * v * (3 - 2 * v);
  w = w * w * (3 - 2 * w);
  const ix0 = Math.imul(i, 73856093);
  const ix1 = (ix0 + 73856093) | 0;
  const iy0 = Math.imul(j, 19349663);
  const iy1 = (iy0 + 19349663) | 0;
  const iz0 = Math.imul(k, 83492791);
  const iz1 = (iz0 + 83492791) | 0;
  const a = RND[((ix0 ^ iy0 ^ iz0) >>> 7) & 4095];
  const b = RND[((ix0 ^ iy1 ^ iz0) >>> 7) & 4095];
  const c = RND[((ix0 ^ iy0 ^ iz1) >>> 7) & 4095];
  const d = RND[((ix0 ^ iy1 ^ iz1) >>> 7) & 4095];
  const e = a + (RND[((ix1 ^ iy0 ^ iz0) >>> 7) & 4095] - a) * u;
  const f = b + (RND[((ix1 ^ iy1 ^ iz0) >>> 7) & 4095] - b) * u;
  const g = c + (RND[((ix1 ^ iy0 ^ iz1) >>> 7) & 4095] - c) * u;
  const h = d + (RND[((ix1 ^ iy1 ^ iz1) >>> 7) & 4095] - d) * u;
  const m = e + (f - e) * v;
  return m + (g + (h - g) * v - m) * w;
};

// Catmull-Rom through points of any dimension
export const spline = (P: readonly Vec[], k = 4): Vec[] => {
  const out: Vec[] = [];
  const n = P.length;
  for (let i = 0; i < n - 1; i++) {
    const a = P[Math.max(0, i - 1)];
    const b = P[i];
    const c = P[i + 1];
    const d = P[Math.min(n - 1, i + 2)];
    for (let j = 0; j < k; j++) {
      const t = j / k;
      out.push(
        b.map((v, q) => {
          const w =
            0.5 *
            (2 * v +
              (c[q] - a[q]) * t +
              (2 * a[q] - 5 * v + 4 * c[q] - d[q]) * t * t +
              (3 * v - a[q] - 3 * c[q] + d[q]) * t * t * t);
          return q > 2 ? Math.max(0.002, w) : w;
        }),
      );
    }
  }
  out.push([...P[n - 1]]);
  return out;
};
