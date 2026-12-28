// mesh the skin inside a box. paint(x,y,z,nx,ny,nz,skin,ao) => linear colour
import { mix } from '../shape/colour.ts';
import type { Geo } from '../shape/geo.ts';
import { clamp } from '../shape/noise.ts';
import type { Flag, Painter, Rgb, Skin, Vec } from '../shape/types.ts';
import type { Part } from './field.ts';
import type { Sculpt } from './sculpt.ts';
import type { Point } from './slit.ts';
import { slit } from './slit.ts';

const ED = new Int8Array([0, 1, 2, 3, 4, 5, 6, 7, 0, 2, 1, 3, 4, 6, 5, 7, 0, 4, 1, 5, 2, 6, 3, 7]);

export function meshSkin(
  S: Sculpt,
  g: Geo,
  box: Vec[],
  h: number,
  paint: Painter,
  o: MeshOptions = {},
): void {
  g.mark('skin');
  const [[x1], [y0, yt], [z0, zt]] = box;
  const y1 = yt + h * 2;
  const z1 = zt + h * 2;
  const nx = Math.ceil(x1 / h);
  const X = 2 * nx + 1;
  const Y = Math.ceil((y1 - y0) / h) + 1;
  const Z = Math.ceil((z1 - z0) / h) + 1;
  const F = new Float32Array(X * Y * Z).fill(1);
  const B = 6;
  const rad = B * h * 0.87 + h;
  const sRad = 1.5 * Math.sqrt(3) * h;
  const XY = X * Y;
  const activeRow = new Uint8Array(Y * Z);
  for (let k = 0; k < Z; k += B) {
    for (let j = 0; j < Y; j += B) {
      for (let i = nx; i < X; i += B) {
        const L = S.near((i - nx + B / 2) * h, y0 + (j + B / 2) * h, z0 + (k + B / 2) * h, rad);
        if (!L.length || !L.some((p) => !p.cut)) continue;
        for (let c = k; c < Math.min(Z, k + B); c += 2) {
          for (let b = j; b < Math.min(Y, j + B); b += 2) {
            for (let a = i; a < Math.min(X, i + B); a += 2) {
              const sign = S.ballSign(
                (a - nx + 0.5) * h,
                y0 + (b + 0.5) * h,
                z0 + (c + 0.5) * h,
                sRad,
                L,
              );
              if (sign > 0) continue;
              for (let cc = c; cc < Math.min(Z, c + 2); cc++) {
                for (let bb = b; bb < Math.min(Y, b + 2); bb++) {
                  const row = (cc * Y + bb) * X;
                  if (sign === 0) {
                    activeRow[cc * Y + bb] = 1;
                    if (cc > 0) activeRow[(cc - 1) * Y + bb] = 1;
                    if (bb > 0) activeRow[cc * Y + bb - 1] = 1;
                    if (cc > 0 && bb > 0) activeRow[(cc - 1) * Y + bb - 1] = 1;
                  }
                  for (let aa = a; aa < Math.min(X, a + 2); aa++) {
                    F[row + aa] = F[row + 2 * nx - aa] =
                      sign < 0 ? -1 : S.f((aa - nx) * h, y0 + bb * h, z0 + cc * h, L);
                  }
                }
              }
            }
          }
        }
      }
    }
  }
  const V = new Int32Array(X * Y * Z).fill(-1);
  const E = [0, 1, X, X + 1, XY, XY + 1, XY + X, XY + X + 1];
  const tris: number[] = [];
  const bxN = Math.ceil((nx + 1) / B);
  const byN = Math.ceil(Y / B);
  const cl: ([Part[], Part[]] | undefined)[] = Array.from({
    length: bxN * byN * Math.ceil(Z / B),
  });
  const aoMargin = 0.13 + S.P.reduce((m, p) => (p.k > m ? p.k : m), 0);
  const aoRad = rad + h + 0.13;
  const hd = o.m === 11 ? g.paintable(paint) : null;
  const hdBase = hd ? hd.V.length : 0;
  let v0 = -1;
  const info = new Map<number, Point>();
  const put = (p: Vec, N: Vec, sk: Skin, ao: number, c: Rgb): number => {
    const v = g.point(
      p,
      N,
      { m: o.m ?? 0, a: sk.a, b: sk.b, bob: sk.bob, ...(o.team ? { team: 1 } : {}) },
      c,
    );
    if (v0 < 0) v0 = v;
    if (hd) {
      hd.tag.push(sk.tag);
      hd.C.push(...(sk.c || [0, 0, 0]), sk.cw, ao);
      hd.V.push(v);
    }
    if (S.lip) info.set(v, { p, N, sk, ao, c });
    return v;
  };
  for (let k = 0; k < Z - 1; k++) {
    const kb = Math.floor(k / B) * byN;
    for (let j = 0; j < Y - 1; j++) {
      if (!activeRow[k * Y + j]) continue;
      const row = (k * Y + j) * X;
      const jb = (kb + Math.floor(j / B)) * bxN;
      for (let i = 0; i < X - 1; i++) {
        const q = row + i;
        const m =
          (F[q] < 0 ? 1 : 0) |
          (F[q + 1] < 0 ? 2 : 0) |
          (F[q + X] < 0 ? 4 : 0) |
          (F[q + X + 1] < 0 ? 8 : 0) |
          (F[q + XY] < 0 ? 16 : 0) |
          (F[q + XY + 1] < 0 ? 32 : 0) |
          (F[q + XY + X] < 0 ? 64 : 0) |
          (F[q + XY + X + 1] < 0 ? 128 : 0);
        if (m === 0 || m === 255) continue;
        let px = 0;
        let py = 0;
        let pz = 0;
        let n = 0;
        for (let e = 0; e < 24; e += 2) {
          const a = ED[e];
          const b = ED[e + 1];
          if (((m >> a) & 1) === ((m >> b) & 1)) continue;
          const u = F[q + E[a]];
          const t = u / (u - F[q + E[b]]);
          const ax = a & 1;
          const ay = (a >> 1) & 1;
          const az = a >> 2;
          px += ax + ((b & 1) - ax) * t;
          py += ay + (((b >> 1) & 1) - ay) * t;
          pz += az + ((b >> 2) - az) * t;
          n++;
        }
        let x = (i - nx + px / n) * h;
        let y = y0 + (j + py / n) * h;
        let z = z0 + (k + pz / n) * h;
        const bx = Math.floor(Math.abs(x) / h / B);
        const bk = jb + bx;
        let blk = cl[bk];
        if (!blk) {
          const cx = (bx + 0.5) * B * h;
          const cy = y0 + (Math.floor(j / B) + 0.5) * B * h;
          const cz = z0 + (Math.floor(k / B) + 0.5) * B * h;
          blk = cl[bk] = [S.near(cx, cy, cz, rad + 0.06), S.near(cx, cy, cz, aoRad, aoMargin)];
        }
        const [idx, idx2] = blk;
        let N = S.grad(x, y, z, idx);
        const d = clamp(S.f(x, y, z, idx), -h, h) * 0.9;
        x -= N[0] * d;
        y -= N[1] * d;
        z -= N[2] * d;
        N = S.grad(x, y, z, idx);
        const ao =
          clamp(S.f(x + N[0] * 0.05, y + N[1] * 0.05, z + N[2] * 0.05, idx) / 0.05, 0, 1) * 0.55 +
          clamp(S.f(x + N[0] * 0.13, y + N[1] * 0.13, z + N[2] * 0.13, idx2) / 0.13, 0, 1) * 0.45;
        const sk = S.skin(x, y, z, idx);
        let c = paint(x, y, z, N[0], N[1], N[2], sk, ao);
        if (sk.c && sk.cw > 0.01) c = mix(c, sk.c, sk.cw);
        const s = 0.42 + 0.58 * Math.pow(ao, 0.8);
        V[q] = put([x, y, z], N, sk, ao, [c[0] * s, c[1] * s, c[2] * s]);
      }
    }
  }
  const quad = (a: number, b: number, c: number, d: number, flip: boolean): void => {
    if (a < 0 || b < 0 || c < 0 || d < 0) return;
    if (flip) tris.push(a, b, c, a, c, d);
    else tris.push(a, c, b, a, d, c);
  };
  for (let k = 1; k < Z - 1; k++) {
    for (let j = 1; j < Y - 1; j++) {
      if (!activeRow[k * Y + j]) continue;
      const row = (k * Y + j) * X;
      for (let i = 1; i < X - 1; i++) {
        const q = row + i;
        const s = F[q] < 0;
        if (s !== F[q + 1] < 0) quad(V[q], V[q - X], V[q - X - XY], V[q - XY], s);
        if (s !== F[q + X] < 0) quad(V[q], V[q - XY], V[q - XY - 1], V[q - 1], s);
        if (s !== F[q + XY] < 0) quad(V[q], V[q - 1], V[q - 1 - X], V[q - X], s);
      }
    }
  }
  if (S.lip) slit(S.lip, tris, info, put);
  g.tris(tris);
  if (hd) {
    const off = hdBase - v0;
    for (let i = 0; i < tris.length; i++) hd.T.push(tris[i] + off);
  }
  g.mark('');
}

export interface MeshOptions {
  m?: number;
  team?: Flag;
}
