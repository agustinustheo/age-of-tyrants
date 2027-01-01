// The Sapphire Armada: a lighthouse in a basin of the sea, with a golden sea dragon around it.
import { horn, sheet } from '../../creatures/pieces.ts';
import { TAU } from '../../people/colours.ts';
import { M } from '../../shape/channels.ts';
import { smooth } from '../../shape/noise.ts';
import type { Vec } from '../../shape/types.ts';
import type { Kit } from '../kit.ts';
import { arch, corners, flames, GILT, QUARTER, ruins, sides4 } from './parts.ts';

const CHALK = '#d9d3c4';
/** Darker than the roofs of the castle: next to them a player's blue has to stand out. */
const SEA = '#1f6a86';
const SLATE = '#2b3f6c';
const FIN = '#dd8a22';

/** Winds up the tower and looks out over the front. */
function serpent(g: Kit): void {
  const n = 72;
  const from = 0.2;
  const turns = 1.95;
  const at = (t: number): Vec => {
    const a = from + (t - 1) * turns * TAU;
    const y = 0.02 + t * 4.1;
    const r = 1.74 - 0.5 * smooth(2.3, 2.95, y);
    const k = 0.05 + 0.2 * Math.sin(Math.min(1, t * 1.5) * 1.57) - 0.05 * t;
    return [Math.sin(a) * r, y, Math.cos(a) * r, k, k * 1.05];
  };
  const P: Vec[] = Array.from({ length: n + 1 }, (_, i) => at(i / n));
  const e = P[n];
  // the neck leaves the wall, rises, and bends forward
  const neck = (x: number, h: number, z: number, r: number): Vec => [
    e[0] + x,
    e[1] + h,
    e[2] + z,
    r,
    r,
  ];
  P.push(
    neck(0.22, 0.16, 0.12, 0.2),
    neck(0.34, 0.46, 0.34, 0.19),
    neck(0.3, 0.82, 0.5, 0.17),
    neck(0.2, 1.06, 0.68, 0.16),
  );
  g.tube(P, { c: GILT, m: M.METAL, s: 10 });
  // one long fin along the back
  const fin = P.slice(5, -1).map((p, i) => {
    const l = Math.hypot(p[0], p[2]);
    const [u, v] = [p[0] / l, p[2] / l];
    const h = (i % 2 ? 0.24 : 0.13) * Math.min(1, i / 12) + 0.02;
    const on = (d: number): Vec => [p[0] + u * d * 0.6, p[1] + d * 0.8, p[2] + v * d * 0.6];
    return [on(p[3] * 0.8), on(p[3] * 0.9 + h)];
  });
  sheet(g, fin, () => ({ c: FIN, m: M.METAL }));
  const head = P[P.length - 1];
  g.at(
    head[0],
    head[1],
    head[2],
    (k) => {
      const gold = { c: GILT, m: M.METAL };
      k.tube(
        [
          [0, 0.0, -0.16, 0.13, 0.14],
          [0, 0.07, 0.04, 0.18, 0.17],
          [0, 0.07, 0.26, 0.13, 0.11],
          [0, 0.06, 0.5, 0.1, 0.075],
          [0, 0.05, 0.7, 0.06, 0.055],
        ],
        { ...gold, s: 9 },
      );
      k.tube(
        [
          [0, -0.06, -0.02, 0.12, 0.08],
          [0, -0.2, 0.22, 0.09, 0.05],
          [0, -0.3, 0.54, 0.05, 0.035],
        ],
        { ...gold, s: 7 },
      );
      k.ball(0, -0.07, 0.2, 0.08, 0.06, 0.2, { c: '#7a1f12', s: 7, k: 5 });
      for (const s of [1, -1]) {
        k.ball(s * 0.14, 0.14, 0.12, 0.05, 0.05, 0.06, { c: '#ffffff', m: M.GLOW, s: 7, k: 5 });
        for (let i = 0; i < 3; i++) {
          const z = 0.34 + i * 0.13;
          k.cone([s * 0.07, 0.02, z], [s * 0.07, -0.11, z + 0.01], 0.026, { c: '#fff3cc', s: 4 });
        }
        // a frill behind the jaw
        k.cone([s * 0.13, 0.02, -0.05], [s * 0.42, 0.12, -0.34], 0.1, {
          c: FIN,
          m: M.METAL,
          r2: 0.03,
        });
        k.cone([s * 0.12, -0.08, -0.05], [s * 0.34, -0.16, -0.32], 0.08, {
          c: FIN,
          m: M.METAL,
          r2: 0.03,
        });
      }
      horn(
        k,
        [
          [0.09, 0.18, 0.0],
          [0.17, 0.4, -0.2],
          [0.18, 0.5, -0.52],
        ],
        0.07,
        { c: FIN, m: M.METAL },
      );
    },
    { ry: -0.1, s: 1.5 },
  );
}

/** A flat ring of foam on the water, or a piece of one. */
function foam(g: Kit, r: number, from: number, to: number): void {
  g.tube(
    Array.from({ length: 9 }, (_, i) => {
      const a = from + ((to - from) * i) / 8;
      const k = 0.045 * Math.sin((i / 8) * Math.PI) + 0.004;
      return [Math.sin(a) * r, 0.1, Math.cos(a) * r, k, 0.012];
    }),
    { c: '#a8dbe6', s: 5 },
  );
}

export function sapphire(g: Kit): void {
  const stone = { c: CHALK, m: M.STONE };
  const eight = { s: 8, off: TAU / 16, flat: 1 };
  // the basin
  g.box(0, -0.8, 0, 4.8, 0.86, 4.8, { c: g.st.base, m: M.STONE });
  g.box(0, 0.06, 0, 4.4, 0.03, 4.4, { c: SEA });
  sides4(g, (k) => {
    k.box(0, 0.06, 2.3, 4.8, 0.14, 0.2, { c: g.st.base, m: M.STONE });
  });
  for (let i = 0; i < 7; i++) {
    foam(g, 1.98 + 0.14 * (i % 2), i * 0.9 + 0.35, i * 0.9 + 0.95);
  }
  foam(g, 2.3, 0.62, 0.95);
  for (let i = 0; i < 11; i++) {
    // rocks at the foot, but not below the bridge
    const a = 0.45 + (i / 10) * 5.4;
    const r = 1.62 + 0.12 * Math.sin(i * 2.7);
    const s = 0.2 + 0.08 * Math.sin(i * 1.9);
    g.ball(Math.sin(a) * r, 0.06, Math.cos(a) * r, s * 1.2, s * 1.1, s, {
      c: i % 2 ? '#7f7b70' : '#8f8a7c',
      m: M.STONE,
      lump: 0.14,
      seed: i,
      s: 7,
      k: 5,
    });
  }
  for (const [a, b] of corners) {
    g.cyl(a * 2.2, 0.05, b * 2.2, 0.25, 0.2, 0.75, { ...stone, s: 10 });
    g.cyl(a * 2.2, 0.8, b * 2.2, 0.3, 0, 0.5, { c: SLATE, m: M.TILE, s: 10, bot: 1 });
    g.finial(a * 2.2, 1.27, b * 2.2, 0.9);
  }
  // the first storey, eight-sided so that the dragon can lie close to it
  g.cyl(0, -0.2, 0, 1.68, 1.6, 0.5, { c: g.st.base, m: M.STONE, ...eight });
  g.cyl(0, 0.3, 0, 1.5, 1.38, 1.9, { ...stone, ...eight });
  g.cyl(0, 2.18, 0, 1.46, 1.46, 0.12, { ...g.T(), ...eight, bot: 1 });
  for (let i = 0; i < 16; i++) {
    const a = ((i + 0.5) / 16) * TAU;
    g.box(Math.sin(a) * 1.33, 2.3, Math.cos(a) * 1.33, 0.26, 0.2, 0.1, { ...stone, r: [0, a, 0] });
  }
  for (let i = 0; i < 8; i++) {
    const a = (i * TAU) / 8;
    if (i % 2) {
      // the corners face the player, so they carry the colours
      g.at(
        0,
        1.98,
        0,
        (k) => {
          k.at(0, 0, 1.31, (q) => q.banner(0, 0, 0, 0.68, 1.15), { rx: -0.058 });
          k.box(0, -0.02, 1.31, 0.8, 0.07, 0.07, { c: GILT, m: M.METAL });
        },
        { ry: a },
      );
    } else if (i) {
      arch(g, [Math.sin(a) * 1.37, 0.5, Math.cos(a) * 1.37], a, 0.62, 1.25, {
        fill: SLATE,
        fillM: M.TILE,
        round: true,
        r: 0.06,
        lit: 0.6,
      });
    }
  }
  ruins(g, 2.3, 0.3, 14, [CHALK, g.st.base, SLATE]);
  // the second
  g.cyl(0, 2.25, 0, 0.98, 0.84, 1.9, { ...stone, ...eight });
  g.cyl(0, 4.12, 0, 1.0, 1.0, 0.12, { ...g.T(), ...eight, bot: 1 });
  for (let i = 0; i < 8; i++) {
    const a = (i * TAU) / 8;
    for (const h of [2.55, 3.4]) {
      const r = (0.98 - (h - 2.25) * 0.072) * 0.925;
      g.win(Math.sin(a) * r, h, Math.cos(a) * r, a, 0.16, 0.34);
    }
  }
  // the round storey, and the light
  g.cyl(0, 4.24, 0, 0.66, 0.56, 1.25, { ...stone, s: 14 });
  for (let i = 0; i < 4; i++) {
    g.at(0, 5.4, 0, (k) => k.banner(0, 0, 0.68, 0.52, 1.0), { ry: i * QUARTER + QUARTER / 2 });
  }
  g.cyl(0, 5.42, 0, 0.56, 0.84, 0.12, { ...g.T(), s: 14 });
  g.cyl(0, 5.54, 0, 0.84, 0.84, 0.08, { c: GILT, m: M.METAL, s: 14 });
  for (let i = 0; i < 6; i++) {
    const a = ((i + 0.5) / 6) * TAU;
    g.cyl(Math.sin(a) * 0.7, 5.6, Math.cos(a) * 0.7, 0.04, 0.04, 0.86, {
      c: GILT,
      m: M.METAL,
      s: 6,
    });
  }
  g.ball(0, 5.95, 0, 0.44, 0.36, 0.44, { c: '#fff2b0', m: M.GLOW, s: 12, k: 8 });
  flames(g, 0, 5.9, 0, 0.24, '#ffb02e', 5);
  g.cyl(0, 6.44, 0, 0.8, 0.8, 0.09, { c: GILT, m: M.METAL, s: 14, bot: 1 });
  g.cyl(0, 6.52, 0, 0.88, 0, 1.1, { c: SLATE, m: M.TILE, s: 12, bot: 1 });
  g.pole(0, 7.5, 0, 0.75, 1.1);
  // a bridge over the basin
  g.box(0, -0.1, 1.85, 0.8, 0.4, 1.14, stone);
  for (const s of [1, -1]) {
    g.box(s * 0.45, -0.1, 1.85, 0.1, 0.54, 1.14, { c: g.st.base, m: M.STONE });
    g.cyl(s * 0.45, 0, 2.34, 0.11, 0.1, 0.66, { ...stone, s: 8 });
    g.ball(s * 0.45, 0.75, 2.34, 0.1, 0.12, 0.1, { c: g.st.glow, m: M.GLOW, s: 7, k: 5 });
  }
  arch(g, [0, 0.3, 1.39], 0, 0.72, 1.3, {
    fill: g.st.wood,
    fillM: M.WOOD,
    round: true,
    r: 0.07,
    lit: 0.5,
  });
  serpent(g);
}
