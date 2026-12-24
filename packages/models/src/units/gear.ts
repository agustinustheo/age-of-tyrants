// Saddles for flyers, and a sail for the river reaper.

// saddle blanket and girth for flyers
import { band, drape, sheet } from '../creatures/pieces.ts';
import { GOLD } from '../people/colours.ts';
import type { Sculpt } from '../sculpt/sculpt.ts';
import { M } from '../shape/channels.ts';
import { mix } from '../shape/colour.ts';
import type { Geo } from '../shape/geo.ts';
import type { Rgb, Vec } from '../shape/types.ts';

export const flyTack = (k: Geo, S: Sculpt): void => {
  drape(k, S, {
    y: 0.03,
    z0: -0.2,
    z1: 0.2,
    off: 0.014,
    team: 1,
    trim: GOLD,
    arc: 1.5,
    nz: 4,
    n: 7,
  });
  band(k, S, [0, 0.02, 0.1], [0, 0, 1], 0.035, { off: 0.022, pin: {} });
  band(k, S, [0, 0.02, -0.12], [0, 0, 1], 0.035, { off: 0.022, pin: {} });
};

// spinosaur sail: skin stretched over tall spines, ragged along the top
export const fin = (k: Geo, S: Sculpt): void => {
  const n = 20;
  const G: Vec[][] = [];
  const top = (t: number): number =>
    Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.93 + 0.07)), 0.75);
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const z = 0.1 - t * 1.22;
    const y = S.top(z) - 0.04;
    const h = top(t) * 0.92 * (i % 2 ? 0.955 : 1.02);
    G.push(
      Array.from({ length: 6 }, (_, j) => [0, y + (h * j) / 5, z - 0.1 * (j / 5) * (t + 0.3)]),
    );
  }
  const c = (i: number, j: number): Rgb => {
    const v = j / 5;
    return i % 2
      ? mix(mix('#3a3228', '#c06a2c', Math.min(1, v * 1.5)), '#e0a850', Math.max(0, v - 0.6) * 1.6)
      : mix('#24302b', '#6d3420', v);
  };
  for (const d of [0.007, -0.007]) {
    sheet(
      k,
      G.map((r) => r.map((p) => [d, p[1], p[2]])),
      () => ({ m: M.SCALE, bob: 0.06, cv: c }),
    );
  }
  for (let i = 0; i <= n; i += 2) {
    k.tube(
      G[i].map((p, j) => {
        const r = 0.022 * (1 - j / 7);
        return [p[0], p[1], p[2], r, r];
      }),
      { s: 5, m: M.SCALE, bob: 0.06, c: (t) => mix('#2c3a34', '#8a4a28', t) },
    );
  }
};
