// mesh the skin inside a box. paint(x,y,z,nx,ny,nz,skin,ao) => linear colour
import { mix } from '../shape/colour.ts';
import type { Geo } from '../shape/geo.ts';
import { clamp } from '../shape/noise.ts';
import type { Flag, Painter, Rgb, Skin, Vec } from '../shape/types.ts';
import type { Part } from './field.ts';
import type { Sculpt } from './sculpt.ts';
import type { Point } from './slit.ts';
import { slit } from './slit.ts';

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
  const id = (i: number, j: number, k: number): number => (k * Y + j) * X + i;
  const B = 6;

  const key = (i: number, j: number, k: number): number =>
    (Math.floor(k / B) * 512 + Math.floor(j / B)) * 512 + Math.floor((i - nx) / B);
  const rad = B * h * 0.87 + h;
  for (let k = 0; k < Z; k += B) {
    for (let j = 0; j < Y; j += B) {
      for (let i = nx; i < X; i += B) {
        const L = S.near((i - nx + B / 2) * h, y0 + (j + B / 2) * h, z0 + (k + B / 2) * h, rad);
        if (!L.length || !L.some((p) => !p.cut)) {
          continue;
        }
        for (let c = k; c < Math.min(Z, k + B); c++) {
          for (let b = j; b < Math.min(Y, j + B); b++) {
            for (let a = i; a < Math.min(X, i + B); a++) {
              const v = S.f((a - nx) * h, y0 + b * h, z0 + c * h, L);
              F[id(a, b, c)] = v;
              F[id(2 * nx - a, b, c)] = v;
            }
          }
        }
      }
    }
  }
  const V = new Int32Array(X * Y * Z).fill(-1);
  const E = [0, 1, X, X + 1, X * Y, X * Y + 1, X * Y + X, X * Y + X + 1];
  const ed = [
    [0, 1],
    [2, 3],
    [4, 5],
    [6, 7],
    [0, 2],
    [1, 3],
    [4, 6],
    [5, 7],
    [0, 4],
    [1, 5],
    [2, 6],
    [3, 7],
  ];
  const tris: number[] = [];
  const cl = new Map<number, Part[]>();
  const hd = o.m === 11 ? g.paintable(paint) : null;
  const gi = new Map<number, number>();
  const info = new Map<number, Point>();
  const put = (p: Vec, N: Vec, sk: Skin, ao: number, c: Rgb): number => {
    const v = g.point(
      p,
      N,
      { m: o.m ?? 0, a: sk.a, b: sk.b, bob: sk.bob, ...(o.team ? { team: 1 } : {}) },
      c,
    );
    if (hd) {
      hd.tag.push(sk.tag);
      hd.C.push(...(sk.c || [0, 0, 0]), sk.cw, ao);
      hd.V.push(v);
      gi.set(v, hd.V.length - 1);
    }
    if (S.lip) {
      info.set(v, { p, N, sk, ao, c });
    }
    return v;
  };
  for (let k = 0; k < Z - 1; k++) {
    for (let j = 0; j < Y - 1; j++) {
      for (let i = 0; i < X - 1; i++) {
        const q = id(i, j, k);
        let m = 0;
        for (let e = 0; e < 8; e++) {
          if (F[q + E[e]] < 0) {
            m |= 1 << e;
          }
        }
        if (m === 0 || m === 255) {
          continue;
        }
        let px = 0;
        let py = 0;
        let pz = 0;
        let n = 0;
        for (const [a, b] of ed) {
          if (((m >> a) & 1) === ((m >> b) & 1)) {
            continue;
          }
          const u = F[q + E[a]];
          const v = F[q + E[b]];
          const t = u / (u - v);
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
        const bk = key(nx + Math.floor(Math.abs(x) / h), j, k);
        let L = cl.get(bk);
        if (!L) {
          L = S.near(
            (Math.floor(Math.abs(x) / h / B) + 0.5) * B * h,
            y0 + (Math.floor(j / B) + 0.5) * B * h,
            z0 + (Math.floor(k / B) + 0.5) * B * h,
            rad + 0.06,
          );
          cl.set(bk, L);
        }
        let N = S.grad(x, y, z, L);
        const d = clamp(S.f(x, y, z, L), -h, h) * 0.9;
        x -= N[0] * d;
        y -= N[1] * d;
        z -= N[2] * d;
        N = S.grad(x, y, z, L);
        const ao =
          clamp(S.f(x + N[0] * 0.05, y + N[1] * 0.05, z + N[2] * 0.05, L) / 0.05, 0, 1) * 0.55 +
          clamp(S.f(x + N[0] * 0.13, y + N[1] * 0.13, z + N[2] * 0.13) / 0.13, 0, 1) * 0.45;
        const sk = S.skin(x, y, z, L);
        let c = paint(x, y, z, N[0], N[1], N[2], sk, ao);
        if (sk.c && sk.cw > 0.01) {
          c = mix(c, sk.c, sk.cw);
        }
        const s = 0.42 + 0.58 * Math.pow(ao, 0.8);
        V[q] = put(
          [x, y, z],
          N,
          sk,
          ao,
          c.map((v) => v * s),
        );
      }
    }
  }
  const quad = (a: number, b: number, c: number, d: number, flip: boolean): void => {
    if (a < 0 || b < 0 || c < 0 || d < 0) {
      return;
    }
    if (flip) {
      tris.push(a, b, c, a, c, d);
    } else {
      tris.push(a, c, b, a, d, c);
    }
  };
  for (let k = 1; k < Z - 1; k++) {
    for (let j = 1; j < Y - 1; j++) {
      for (let i = 1; i < X - 1; i++) {
        const q = id(i, j, k);
        const s = F[q] < 0;
        if (s !== F[q + 1] < 0) {
          quad(V[q], V[q - X], V[q - X - X * Y], V[q - X * Y], s);
        }
        if (s !== F[q + X] < 0) {
          quad(V[q], V[q - X * Y], V[q - X * Y - 1], V[q - 1], s);
        }
        if (s !== F[q + X * Y] < 0) {
          quad(V[q], V[q - 1], V[q - 1 - X], V[q - X], s);
        }
      }
    }
  }
  if (S.lip) {
    slit(S.lip, tris, info, put);
  }
  g.tris(tris);
  if (hd) {
    for (const t of tris) {
      hd.T.push(gi.get(t) ?? 0);
    }
  }
  g.mark('');
}

export interface MeshOptions {
  m?: number;
  team?: Flag;
}
