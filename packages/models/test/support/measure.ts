// What the recordings keep of a model.
import { createHash } from 'node:crypto';
import type { ModelGeometry } from '../../src/index.ts';

export type Kind = 'unit' | 'shot' | 'nature' | 'building';
export interface Measure {
  /** Of every number in it. */
  fingerprint: string;
  triangles: number;
  /** Triangles that face away from their normals. */
  inverted: number;
}

const numbersOf = (g: ModelGeometry): [string, ArrayLike<number> & ArrayBufferView][] =>
  Object.keys(g.attributes)
    .sort()
    .map((name) => [name, g.attributes[name].array]);

export function inverted(g: ModelGeometry): number {
  const p = g.attributes.position.array;
  const n = g.attributes.normal.array;
  const I = g.index?.array ?? [];
  let bad = 0;
  for (let f = 0; f < I.length; f += 3) {
    const [i, j, l] = [I[f] * 3, I[f + 1] * 3, I[f + 2] * 3];
    const u = [p[j] - p[i], p[j + 1] - p[i + 1], p[j + 2] - p[i + 2]];
    const v = [p[l] - p[i], p[l + 1] - p[i + 1], p[l + 2] - p[i + 2]];
    const c = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const m = [0, 1, 2].map((k) => n[i + k] + n[j + k] + n[l + k]);
    if (Math.hypot(...c) > 1e-7 && c[0] * m[0] + c[1] * m[1] + c[2] * m[2] < 0) {
      bad++;
    }
  }
  return bad;
}

/** Numbers that are not numbers. */
export const broken = (g: ModelGeometry): number =>
  numbersOf(g).reduce((n, [, a]) => n + Array.from(a).filter((v) => !Number.isFinite(v)).length, 0);

export function measure(g: ModelGeometry): Measure {
  const h = createHash('sha1');
  for (const [name, a] of numbersOf(g)) {
    h.update(name + a.constructor.name);
    h.update(new Uint8Array(a.buffer, a.byteOffset, a.byteLength));
  }
  const I = g.index?.array;
  if (I) {
    h.update(new Uint8Array(I.buffer, I.byteOffset, I.byteLength));
  }
  h.update(JSON.stringify(g.userData));
  return {
    fingerprint: h.digest('hex').slice(0, 12),
    triangles: (I?.length ?? 0) / 3,
    inverted: inverted(g),
  };
}
