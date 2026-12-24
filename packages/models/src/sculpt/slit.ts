// slit the skin along the lips, in front of the mouth corner, so a shut mouth can open. lip: side(y, z) is
// the height above the lip line, open(y, z) says whether the point is in front of the corner
import type { Joint, Rgb, Skin, Vec } from '../shape/types.ts';

export function slit(
  { side, open, joint }: Lip,
  tris: number[],
  info: ReadonlyMap<number, Point>,
  put: Put,
): void {
  const h = new Map<number, { s: number; o: boolean }>();
  const out: number[] = [];
  const known = (v: number): Point => {
    const q = info.get(v);
    if (!q) {
      throw new Error(`no vertex ${v}`);
    }
    return q;
  };
  const at = (v: number) => {
    let q = h.get(v);
    if (!q) {
      const { p } = known(v);
      h.set(v, (q = { s: side(p[1], p[2]), o: open(p[1], p[2]) }));
    }
    return q;
  };
  const seen = new Map<string, number>();
  const cut = (a: number, b: number, up: number): number => {
    if (a > b) {
      [a, b] = [b, a];
    }
    const k = a + '_' + b + up;
    const old = seen.get(k);
    if (old !== undefined) {
      return old;
    }
    const A = known(a);
    const B = known(b);
    const sa = at(a).s;
    const sb = at(b).s;
    const t = sa / (sa - sb);
    const mx = (u: Vec, v: Vec): Vec => u.map((q, i) => q + (v[i] - q) * t);
    const N = mx(A.N, B.N);
    const l = Math.hypot(...N) || 1;
    const p = mx(A.p, B.p);
    const top = sa > 0 ? A : B;
    const neck = top.sk.b || top.sk.a;
    const sk: Skin = { ...top.sk, a: neck, b: undefined };
    if (!up) {
      sk.a = joint(p[1] - 1, p[2]);
      sk.b = neck;
    }
    const v = put(
      p,
      N.map((q) => q / l),
      sk,
      A.ao + (B.ao - A.ao) * t,
      mx(A.c, B.c),
    );
    seen.set(k, v);
    return v;
  };
  for (let i = 0; i < tris.length; i += 3) {
    const t = [tris[i], tris[i + 1], tris[i + 2]];
    const q = t.map(at);
    const up = q.map((v) => v.s > 0);
    const n = up.filter(Boolean).length;
    if (n === 0 || n === 3 || !q.every((v) => v.o)) {
      out.push(...t);
      continue;
    }
    const one = up.findIndex((v) => v === (n === 1));
    const [p, a, b] = [t[one], t[(one + 1) % 3], t[(one + 2) % 3]];
    const u = n === 1 ? 1 : 0;
    const w = 1 - u;
    out.push(p, cut(p, a, u), cut(p, b, u), cut(p, a, w), a, b, cut(p, a, w), b, cut(p, b, w));
  }
  tris.length = 0;
  for (const v of out) {
    tris.push(v);
  }
}

export interface Point {
  p: Vec;
  N: Vec;
  sk: Skin;
  ao: number;
  c: Rgb;
}
/** Adds a vertex and returns its number. */
export type Put = (p: Vec, N: Vec, sk: Skin, ao: number, c: Rgb) => number;
/** The lips of a shut mouth. */
export interface Lip {
  /** Height above the lip line. */
  side: (y: number, z: number) => number;
  /** In front of the mouth corner? */
  open: (y: number, z: number) => boolean;
  joint: (y: number, z: number) => Joint | null;
}
