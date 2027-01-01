// The Emerald Collective: the oldest tree of the forest, and the people who live in it.
import { leaf } from '../../nature.ts';
import { TAU } from '../../people/colours.ts';
import { M } from '../../shape/channels.ts';
import { mix, shade } from '../../shape/colour.ts';
import { spline } from '../../shape/noise.ts';
import type { Rgb, Vec } from '../../shape/types.ts';
import type { Kit } from '../kit.ts';
import { arch, GILT, QUARTER } from './parts.ts';

const BARK = '#7a5a3a';
const DEEP = '#4b3523';
const STRAW = '#c29a45';

const bark = (t: number, a: number): Rgb =>
  mix(DEEP, shade(BARK, 1.1), 0.55 + 0.45 * Math.sin(a * 7 + t * 5));

/** A round house on a deck, `a` around the trunk. */
function house(g: Kit, a: number, out: number, y: number, r: number): void {
  const [x, z] = [Math.sin(a) * out, Math.cos(a) * out];
  g.cyl(x, y - 0.1, z, r * 1.4, r * 1.48, 0.1, { c: g.st.wood, m: M.WOOD, s: 12, bot: 1 });
  for (const d of [-0.5, 0.5]) {
    g.rod(
      [x + Math.cos(a) * r * d, y - 0.08, z - Math.sin(a) * r * d],
      [x * 0.5, y - 1.0, z * 0.5],
      0.075,
      { c: DEEP, m: M.WOOD },
    );
  }
  g.cyl(x, y, z, r, r * 0.95, r * 1.4, g.W({ s: 10 }));
  g.cyl(x, y + r * 1.3, z, r * 1.5, 0, r * 1.95, { c: STRAW, m: M.THATCH, s: 12, bot: 1 });
  g.ball(x, y + r * 3.22, z, 0.07, 0.1, 0.07, { c: GILT, m: M.METAL, s: 7, k: 5 });
  for (const d of [-0.8, 0, 0.8, 1.6]) {
    const b = a + d - 0.1;
    g.win(x + Math.sin(b) * r, y + r * 0.45, z + Math.cos(b) * r, b, 0.15, 0.24);
  }
  for (let i = 0; i < 9; i++) {
    const b = (i / 9) * TAU;
    const p = [x + Math.sin(b) * r * 1.38, y, z + Math.cos(b) * r * 1.38];
    g.rod(p, [p[0], y + 0.2, p[2]], 0.025, { c: g.st.wood });
  }
}

/** The lookout in the top of the tree. */
function lookout(g: Kit, y: number): void {
  const eight = { s: 8, off: TAU / 16, flat: 1 };
  g.cyl(0, y - 0.9, 0, 0.3, 0.42, 0.9, { c: DEEP, m: M.WOOD, s: 8 });
  g.cyl(0, y, 0, 0.95, 1.0, 0.12, { c: g.st.wood, m: M.WOOD, ...eight, bot: 1 });
  g.cyl(0, y + 0.1, 0, 0.66, 0.62, 0.92, g.W(eight));
  for (let i = 0; i < 8; i++) {
    const a = (i * TAU) / 8;
    g.win(Math.sin(a) * 0.6, y + 0.38, Math.cos(a) * 0.6, a, 0.2, 0.34);
  }
  g.cyl(0, y + 0.98, 0, 1.0, 0, 1.35, { c: STRAW, m: M.THATCH, ...eight, bot: 1 });
  g.pole(0, y + 2.28, 0, 0.6, 1.0);
}

export function emerald(g: Kit): void {
  const eight = { s: 8, off: TAU / 16, flat: 1 };
  // a hill held by old stones, not a box
  g.cyl(0, -0.8, 0, 2.64, 2.56, 0.9, { c: '#6f6a56', m: M.STONE, ...eight });
  g.cyl(0, 0.1, 0, 2.52, 2.3, 0.1, { c: '#58752f', m: M.LEAF, s: 16 });
  g.cyl(0, 0.18, 0, 2.2, 1.5, 0.28, { c: '#628538', m: M.LEAF, s: 18 });
  // trunk, roots and boughs
  g.tube(
    [
      [0, 0.1, 0, 1.45, 1.42],
      [0, 0.6, 0, 1.1, 1.08],
      [0.02, 1.4, 0, 0.9, 0.9],
      [0.03, 2.5, 0.02, 0.78, 0.78],
      [0, 3.6, 0, 0.72, 0.72],
      [0, 4.6, 0, 0.58, 0.58],
      [0, 5.9, 0, 0.3, 0.3],
    ],
    { c: bark, m: M.WOOD, s: 20 },
  );
  // the rings of the wood, for when nothing but a stump is left
  g.cyl(0, 0.45, 0, 1.0, 1.0, 0.4, { c: '#c79a5c', m: M.WOOD, s: 20 });
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU + 0.35;
    const l = 2.38 + 0.12 * Math.sin(i * 2.4);
    const at = (r: number, y: number, w: number, turn: number): Vec => [
      Math.sin(a + turn) * r,
      y,
      Math.cos(a + turn) * r,
      w,
      w * 1.15,
    ];
    g.tube(
      spline([
        at(0.75, 1.3, 0.2, 0),
        at(1.15, 0.68, 0.25, 0.05),
        at(1.7, 0.36, 0.19, 0.12),
        at(l, 0.12, 0.13, 0.22),
        at(l + 0.16, -0.4, 0.06, 0.24),
      ]),
      { c: bark, m: M.WOOD, s: 7 },
    );
  }
  const crown: [a: number, out: number, y: number, r: number][] = [
    [0.1, 1.5, 5.25, 0.8],
    [1.45, 1.5, 5.25, 0.82],
    [2.4, 1.45, 5.15, 0.95],
    [3.4, 1.45, 5.3, 0.98],
    [4.4, 1.45, 5.15, 0.95],
    [5.4, 1.5, 5.15, 0.9],
    [0.78, 1.15, 5.55, 0.82],
    [2.4, 0.85, 5.95, 0.85],
    [3.95, 0.9, 6.0, 0.9],
    [5.5, 0.9, 5.9, 0.85],
  ];
  crown.forEach(([a, out, y, r], i) => {
    const [x, z] = [Math.sin(a) * out, Math.cos(a) * out];
    if (i < 6) {
      g.tube(
        spline([
          [0, 3.5 + (i % 2) * 0.3, 0, 0.3, 0.3],
          [x * 0.6, y - 0.95, z * 0.6, 0.21, 0.21],
          [x, y - 0.2, z, 0.11, 0.11],
        ]),
        { c: bark, m: M.WOOD, s: 7 },
      );
    }
    const c = ['#3f7f38', '#56923a', '#33692f'][i % 3];
    leaf(g, x, y, z, r, shade(c, 0.95 + (y - 5.1) * 0.25), i * 3);
    for (let k = 0; k < 4; k++) {
      const b = a + (k - 1.5) * 0.8;
      leaf(
        g,
        x + Math.sin(b) * r * 0.66,
        y - 0.2 + (k % 2) * 0.34,
        z + Math.cos(b) * r * 0.66,
        r * 0.5,
        shade(c, 1.0 + (k % 2) * 0.22),
        i + k * 5,
      );
    }
    // blossoms, and lanterns below the boughs
    for (const k of [-1, 1]) {
      const b = a + k * 0.42;
      g.ball(
        x + Math.sin(b) * r * 0.98,
        y + 0.16 * k + 0.1,
        z + Math.cos(b) * r * 0.98,
        0.12,
        0.11,
        0.12,
        { c: k > 0 ? '#ffe080' : '#f7b3c4', s: 6, k: 4 },
      );
    }
    if (i < 6) {
      const q = [x * 1.05, y - r * 0.55, z * 1.05];
      const d = 0.34 + (i % 3) * 0.14;
      g.rod(q, [q[0], q[1] - d, q[2]], 0.026, { c: DEEP });
      g.ball(q[0], q[1] - d - 0.1, q[2], 0.13, 0.17, 0.13, { c: '#ffb640', m: M.GLOW, s: 7, k: 5 });
    }
  });
  lookout(g, 6.15);
  // the way up
  const steps = 30;
  const rail: Vec[] = [];
  for (let i = 0; i < steps; i++) {
    const t = i / (steps - 1);
    const a = 1.05 + t * 5.5;
    const y = 0.5 + t * 2.1;
    const r = 1.34 - Math.min(1, t * 1.6) * 0.24;
    const [u, v] = [Math.sin(a), Math.cos(a)];
    g.box(u * r, y, v * r, 0.56, 0.08, 0.24, {
      c: '#a5763f',
      m: M.WOOD,
      r: [0, a + QUARTER, 0],
    });
    const p = [u * (r + 0.24), y + 0.3, v * (r + 0.24)];
    rail.push([...p, 0.03, 0.03]);
    if (i % 2) {
      g.rod([p[0], y, p[2]], p, 0.025, { c: g.st.wood });
    }
  }
  g.tube(rail, { c: '#c08a4a', m: M.WOOD, s: 5 });
  house(g, 0.12, 1.42, 2.8, 0.46);
  house(g, 1.5, 1.42, 2.6, 0.46);
  house(g, 3.7, 1.35, 2.8, 0.44);
  arch(g, [0, 0.42, 1.24], 0, 0.84, 1.3, {
    fill: '#1d130b',
    frame: GILT,
    frameM: M.METAL,
    lit: 0.68,
    r: 0.07,
  });
  for (let i = 0; i < 4; i++) {
    // wide cloths between the houses, where the trunk is bare
    const a = i * QUARTER + QUARTER / 2;
    g.at(0, 3.5, 0, (k) => k.banner(0, 0, 0.86, 0.72, 1.7), { ry: a });
    g.at(
      0,
      3.47,
      0,
      (k) => k.rod([-0.44, 0, 0.86], [0.44, 0, 0.86], 0.045, { c: GILT, m: M.METAL }),
      {
        ry: a,
      },
    );
  }
  // a ring of standing stones
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU + TAU / 16;
    const [x, z] = [Math.sin(a) * 2.34, Math.cos(a) * 2.34];
    const h = 0.72 + 0.16 * Math.sin(i * 2.6);
    g.box(x, 0.05, z, 0.32, h, 0.22, { c: '#a5a18c', m: M.STONE, t: 0.78, r: [0, a, 0] });
    g.ball(x, 0.1 + h, z, 0.09, 0.09, 0.09, { c: '#ffc25a', m: M.GLOW, s: 6, k: 4 });
  }
}
