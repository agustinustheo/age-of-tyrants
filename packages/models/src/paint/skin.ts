// Painted skin for a dinosaur: three flat views of its right side, painted with fine folds, creases
// and cavities that no polygon mesh could hold. The shader blends them by the surface normal and ignores
// any view whose stored depth disagrees with the point being shaded.
import { srgbEnc } from '../shape/colour.ts';
import { clamp } from '../shape/noise.ts';
import type { FlatHide, Vec } from '../shape/types.ts';
import type { Picture } from './sheet.ts';

function flatten(
  P: readonly number[],
  N: readonly number[],
  T: readonly number[],
  w: number,
  h: number,
  U: Float64Array,
  V: Float64Array,
  dAxis: 0 | 1 | 2,
  Z: Float32Array,
  I: Int32Array,
  B: Float32Array,
): void {
  const n = w * h;
  Z.fill(-1e9, 0, n);
  I.fill(-1, 0, n);
  for (let t = 0; t < T.length; t += 3) {
    const a = T[t];
    const b = T[t + 1];
    const c = T[t + 2];
    if (N[a * 3 + dAxis] + N[b * 3 + dAxis] + N[c * 3 + dAxis] <= 0) {
      continue;
    }
    const ax = U[a];
    const ay = V[a];
    const bx = U[b];
    const by = V[b];
    const cx = U[c];
    const cy = V[c];
    const abx = bx - ax;
    const aby = by - ay;
    const acx = cx - ax;
    const acy = cy - ay;
    const D = abx * acy - acx * aby;
    if (Math.abs(D) < 1e-6) {
      continue;
    }
    const za = P[a * 3 + dAxis];
    const zb = P[b * 3 + dAxis];
    const zc = P[c * 3 + dAxis];
    const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx) - 0.5));
    const x1 = Math.min(w - 1, Math.ceil(Math.max(ax, bx, cx) + 0.5));
    const y0 = Math.max(0, Math.floor(Math.min(ay, by, cy) - 0.5));
    const y1 = Math.min(h - 1, Math.ceil(Math.max(ay, by, cy) + 0.5));
    for (let y = y0; y <= y1; y++) {
      const dy = y - ay;
      const row = y * w;
      for (let x = x0; x <= x1; x++) {
        const dx = x - ax;
        const q = (abx * dy - dx * aby) / D;
        const r = (dx * acy - acx * dy) / D;
        const p = 1 - q - r;
        if (p < -0.02 || q < -0.02 || r < -0.02) {
          continue;
        }
        const z = p * za + r * zb + q * zc;
        const i = row + x;
        if (z > Z[i]) {
          Z[i] = z;
          I[i] = t;
          const bi = i * 3;
          B[bi] = p;
          B[bi + 1] = r;
          B[bi + 2] = q;
        }
      }
    }
  }
}

// mean height of the painted neighbours, by running sums
function blur(
  Z: Float32Array,
  I: Int32Array,
  w: number,
  h: number,
  r: number,
  A: Float32Array,
  C: Float32Array,
  out: Float32Array,
): void {
  for (let y = 0; y < h; y++) {
    const row = y * w;
    let s = 0;
    let c = 0;
    for (let x = -r; x < w; x++) {
      const xr = x + r;
      if (xr >= 0 && xr < w && I[row + xr] >= 0) {
        s += Z[row + xr];
        c++;
      }
      const xl = x - r - 1;
      if (xl >= 0 && xl < w && I[row + xl] >= 0) {
        s -= Z[row + xl];
        c--;
      }
      if (x >= 0) {
        A[row + x] = s;
        C[row + x] = c;
      }
    }
  }
  for (let x = 0; x < w; x++) {
    let s = 0;
    let c = 0;
    for (let y = -r; y < h; y++) {
      const yr = y + r;
      if (yr >= 0 && yr < h) {
        const j = yr * w + x;
        s += A[j];
        c += C[j];
      }
      const yl = y - r - 1;
      if (yl >= 0 && yl < h) {
        const j = yl * w + x;
        s -= A[j];
        c -= C[j];
      }
      if (y >= 0) {
        out[y * w + x] = Math.fround(s) / (c || 1);
      }
    }
  }
}

export function paintSkin(H: FlatHide): SkinPicture {
  const { P, N, C, tag, paint } = H;
  const n = P.length / 3;
  let x1 = 0;
  let y0 = 1e9;
  let y1 = -1e9;
  let z0 = 1e9;
  let z1 = -1e9;
  for (let i = 0; i < n; i++) {
    const px = P[i * 3];
    const py = P[i * 3 + 1];
    const pz = P[i * 3 + 2];
    const ax = px < 0 ? -px : px;
    if (ax > x1) x1 = ax;
    if (py < y0) y0 = py;
    if (py > y1) y1 = py;
    if (pz < z0) z0 = pz;
    if (pz > z1) z1 = pz;
  }
  const g = 3;
  const D = 640 / Math.max(z1 - z0, y1 - y0);
  const L = Math.ceil((z1 - z0) * D) + g * 2;
  const Hh = Math.ceil((y1 - y0) * D) + g * 2;
  const Wd = Math.ceil(x1 * D) + g * 2;
  const W = L + Wd;
  const Ht = Hh + Wd;
  const out = new Uint8Array(W * Ht * 4);
  const S = 1 / H.s;
  const Hy = H.y;
  const Hz = H.z;
  const xu = new Float64Array(n);
  const yu = new Float64Array(n);
  const zu = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const px = P[i * 3];
    xu[i] = (px > 0 ? px : 0) * D + g;
    yu[i] = (P[i * 3 + 1] - y0) * D + g;
    zu[i] = (P[i * 3 + 2] - z0) * D + g;
  }
  const half: number[] = [];
  const HT = H.T;
  for (let t = 0; t < HT.length; t += 3) {
    const a = HT[t];
    const b = HT[t + 1];
    const c = HT[t + 2];
    if (P[a * 3] > 0 || P[b * 3] > 0 || P[c * 3] > 0) {
      half.push(a, b, c);
    }
  }
  const [r0, r1, r2] = [0.007, 0.018, 0.045].map((k) => Math.max(2, Math.round(k * 640)));
  const skC: Vec = [0, 0, 0];
  const sk = { tag: tag[0], cw: 0, c: skC };
  const maxPix = Math.max(L * Hh, L * Wd, Wd * Hh);
  const Z = new Float32Array(maxPix);
  const I = new Int32Array(maxPix);
  const B = new Float32Array(maxPix * 3);
  const tmpA = new Float32Array(maxPix);
  const tmpC = new Float32Array(maxPix);
  const bl0 = new Float32Array(maxPix);
  const bl1 = new Float32Array(maxPix);
  const bl2 = new Float32Array(maxPix);
  const done = new Uint8Array(maxPix);
  let frontA = new Int32Array(maxPix);
  let frontB = new Int32Array(maxPix);
  const specs: [
    number,
    number,
    number,
    number,
    Float64Array,
    Float64Array,
    0 | 1 | 2,
    number,
    number,
  ][] = [
    [0, 0, L, Hh, zu, yu, 0, 0, x1],
    [0, Hh, L, Wd, zu, xu, 1, y0, y1 - y0],
    [L, 0, Wd, Hh, xu, yu, 2, z0, z1 - z0],
  ];
  for (const [ox, oy, w, h, U, V, dAxis, a0, span] of specs) {
    const np = w * h;
    flatten(P, N, half, w, h, U, V, dAxis, Z, I, B);
    blur(Z, I, w, h, r0, tmpA, tmpC, bl0);
    blur(Z, I, w, h, r1, tmpA, tmpC, bl1);
    blur(Z, I, w, h, r2, tmpA, tmpC, bl2);
    done.fill(0, 0, np);
    let fLen = 0;
    for (let y = 0; y < h; y++) {
      const row = y * w;
      const outRow = (oy + y) * W + ox;
      for (let x = 0; x < w; x++) {
        const i = row + x;
        const t = I[i];
        if (t < 0) {
          continue;
        }
        const k0 = half[t];
        const k1 = half[t + 1];
        const k2 = half[t + 2];
        const bi = i * 3;
        const b0 = B[bi];
        const b1 = B[bi + 1];
        const b2 = B[bi + 2];
        const k03 = k0 * 3;
        const k13 = k1 * 3;
        const k23 = k2 * 3;
        const nx = N[k03] * b0 + N[k13] * b1 + N[k23] * b2;
        const ny = N[k03 + 1] * b0 + N[k13 + 1] * b1 + N[k23 + 1] * b2;
        const nz = N[k03 + 2] * b0 + N[k13 + 2] * b1 + N[k23 + 2] * b2;
        const l = Math.hypot(nx, ny, nz) || 1;
        // hollows go dark and raised muscle goes light, at three brush sizes
        const zi = Z[i];
        const cav =
          clamp(((bl0[i] - zi) * D) / r0, -1, 1) * 0.9 +
          clamp(((bl1[i] - zi) * D) / r1, -1, 1) * 0.75 +
          clamp(((bl2[i] - zi) * D) / r2, -1, 1) * 0.4;
        const k05 = k0 * 5;
        const k15 = k1 * 5;
        const k25 = k2 * 5;
        sk.tag = tag[b0 > b1 ? (b0 > b2 ? k0 : k2) : b1 > b2 ? k1 : k2];
        sk.cw = C[k05 + 3] * b0 + C[k15 + 3] * b1 + C[k25 + 3] * b2;
        skC[0] = C[k05] * b0 + C[k15] * b1 + C[k25] * b2;
        skC[1] = C[k05 + 1] * b0 + C[k15 + 1] * b1 + C[k25 + 1] * b2;
        skC[2] = C[k05 + 2] * b0 + C[k15 + 2] * b1 + C[k25 + 2] * b2;
        const ao = C[k05 + 4] * b0 + C[k15 + 4] * b1 + C[k25 + 4] * b2;
        const c = paint(
          (P[k03] * b0 + P[k13] * b1 + P[k23] * b2) * S,
          (P[k03 + 1] * b0 + P[k13 + 1] * b1 + P[k23 + 1] * b2 - Hy) * S,
          (P[k03 + 2] * b0 + P[k13 + 2] * b1 + P[k23 + 2] * b2 - Hz) * S,
          nx / l,
          ny / l,
          nz / l,
          sk,
          ao,
          cav,
        );
        const o = (outRow + x) * 4;
        const s = 0.42 + 0.58 * Math.pow(ao, 0.7);
        out[o] = srgbEnc(c[0] * s);
        out[o + 1] = srgbEnc(c[1] * s);
        out[o + 2] = srgbEnc(c[2] * s);
        out[o + 3] = clamp((zi - a0) / span, 0, 1) * 255;
        done[i] = 1;
        if (x + 1 < w && I[i + 1] < 0 && !done[i + 1]) {
          done[i + 1] = 2;
          frontA[fLen++] = i + 1;
        }
        if (x > 0 && I[i - 1] < 0 && !done[i - 1]) {
          done[i - 1] = 2;
          frontA[fLen++] = i - 1;
        }
        if (y + 1 < h && I[i + w] < 0 && !done[i + w]) {
          done[i + w] = 2;
          frontA[fLen++] = i + w;
        }
        if (y > 0 && I[i - w] < 0 && !done[i - w]) {
          done[i - w] = 2;
          frontA[fLen++] = i - w;
        }
      }
    }
    // bleed the paint past the outline so edges never pick up blank canvas
    for (let e = 0; e < 3; e++) {
      for (let j = 0; j < fLen; j++) {
        const ri = frontA[j];
        const x = ri % w;
        const y = (ri / w) | 0;
        const ro = ((oy + y) * W + ox + x) * 4;
        const fo =
          x + 1 < w && done[ri + 1] === 1
            ? ro + 4
            : x > 0 && done[ri - 1] === 1
              ? ro - 4
              : y + 1 < h && done[ri + w] === 1
                ? ro + W * 4
                : ro - W * 4;
        out[ro] = out[fo];
        out[ro + 1] = out[fo + 1];
        out[ro + 2] = out[fo + 2];
        out[ro + 3] = out[fo + 3];
      }
      let next = 0;
      for (let j = 0; j < fLen; j++) {
        const ri = frontA[j];
        done[ri] = 1;
        if (e === 2) continue;
        const x = ri % w;
        const y = (ri / w) | 0;
        if (x + 1 < w && !done[ri + 1]) {
          done[ri + 1] = 2;
          frontB[next++] = ri + 1;
        }
        if (x > 0 && !done[ri - 1]) {
          done[ri - 1] = 2;
          frontB[next++] = ri - 1;
        }
        if (y + 1 < h && !done[ri + w]) {
          done[ri + w] = 2;
          frontB[next++] = ri + w;
        }
        if (y > 0 && !done[ri - w]) {
          done[ri - w] = 2;
          frontB[next++] = ri - w;
        }
      }
      [frontA, frontB] = [frontB, frontA];
      fLen = next;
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

/** A painted skin and where its three views sit in the animal's space. */
export interface SkinPicture extends Picture {
  /** Origin and pixels per unit: x, y, z, scale. */
  o: Vec;
  /** Layout in the image: side width, side height, 1 / width, 1 / height. */
  s: Vec;
  /** Depth span of each view: x, y, z, 1. */
  r: Vec;
}
