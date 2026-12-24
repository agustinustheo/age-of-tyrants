// Grass tufts and reeds, kept per 8x8 tiles so that whole clumps can be left out.
import type { Rgb } from '@tyrants/models';
import type { Biome, World } from '@tyrants/sim';
import { noise2, TER } from '@tyrants/sim';
import { BIOME } from './biomes.ts';
import { rgbOf } from './projection.ts';

export interface Tuft {
  x: number;
  y: number;
  z: number;
  /** Which picture. */
  v: number;
  c: Rgb;
}
export interface Clump {
  L: Tuft[];
  /** The middle. */
  x: number;
  z: number;
}

export function growTufts(w: World, biome: Biome): Clump[] {
  const B = BIOME[biome];
  const clumps: Clump[] = [];
  const N = w.N;
  const C = 8;
  const cs = B.tuft.map(rgbOf);
  const Fz = noise2(77);
  let s = w.cfg.seed | 1;
  const R = () => (s = Math.imul(s, 48271) & 0x7fffffff) / 0x7fffffff;
  for (let cz = 0; cz < N; cz += C) {
    for (let cx = 0; cx < N; cx += C) {
      const L: Tuft[] = [];
      for (let z = cz; z < Math.min(N, cz + C); z++) {
        for (let x = cx; x < Math.min(N, cx + C); x++) {
          const t = w.map.ter[z * N + x];
          if (t === TER.WATER || t === TER.SAND) {
            continue;
          }
          const n = Fz(x * 0.14, z * 0.14, 2);
          const k =
            t === TER.SHALLOW
              ? 0.35
              : t === TER.DIRT
                ? 0.3
                : t === TER.FOREST
                  ? 0.5
                  : Math.max(0, (n - 0.3) * 2.6);
          let q = B.dens * k;
          while (q > 0) {
            if (R() < q) {
              const X = x + R();
              const Z = z + R();
              L.push({
                x: X,
                y: t === TER.SHALLOW ? -0.28 : w.height(X, Z),
                z: Z,
                v: (R() * 3) | 0,
                c: t === TER.SHALLOW ? rgbOf('#6f8a3c') : cs[(R() * 3) | 0],
              });
            }
            q--;
          }
        }
      }
      if (L.length) {
        clumps.push({ L, x: cx + C / 2, z: cz + C / 2 });
      }
    }
  }
  return clumps;
}
