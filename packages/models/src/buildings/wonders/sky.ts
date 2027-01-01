// The Skybound Order: a tower with a landing for flyers, and a golden quetzal about to leave it.
import { horn, sheet } from '../../creatures/pieces.ts';
import { TAU } from '../../people/colours.ts';
import { M } from '../../shape/channels.ts';
import { mix } from '../../shape/colour.ts';
import { spline } from '../../shape/noise.ts';
import type { Vec } from '../../shape/types.ts';
import type { Kit } from '../kit.ts';
import { arch, corners, fire, GILT, lathe, QUARTER, ruins, terrace } from './parts.ts';

const AMBER = '#ffab33';
/** The underside of the wings, darker so that their edges show. */
const COPPER = '#c9742a';

/** Upright on the tower with its wings thrown open. */
function quetzal(g: Kit): void {
  const gold = { c: GILT, m: M.METAL };
  g.tube(
    [
      [0, -0.32, -0.5, 0.03, 0.03],
      [0, -0.16, -0.24, 0.12, 0.12],
      [0, 0.2, -0.08, 0.21, 0.2],
      [0, 0.62, 0.04, 0.24, 0.23],
      [0, 0.98, 0.1, 0.15, 0.15],
      [0, 1.3, 0.08, 0.095, 0.1],
      [0, 1.6, 0.14, 0.09, 0.1],
      [0, 1.72, 0.3, 0.12, 0.12],
      [0, 1.66, 0.58, 0.085, 0.08],
      [0, 1.5, 1.2, 0.015, 0.02],
    ],
    { ...gold, s: 10 },
  );
  g.tube(
    [
      [0, 1.6, 0.34, 0.07, 0.05],
      [0, 1.46, 0.64, 0.045, 0.035],
      [0, 1.3, 1.02, 0.01, 0.01],
    ],
    { ...gold, s: 6 },
  );
  horn(
    g,
    [
      [0, 1.8, 0.3],
      [0, 2.06, 0.08],
      [0, 2.16, -0.3],
    ],
    0.1,
    { c: AMBER, m: M.METAL, flat: 1.7 },
  );
  for (const s of [1, -1]) {
    g.ball(s * 0.1, 1.76, 0.38, 0.035, 0.035, 0.035, { c: '#3a1c08', s: 6, k: 4 });
    g.rod([s * 0.13, 0.12, -0.02], [s * 0.22, -0.16, 0.18], 0.085, gold);
    g.rod([s * 0.22, -0.16, 0.18], [s * 0.2, -0.42, 0.08], 0.06, gold);
    for (const d of [-0.5, 0, 0.5]) {
      g.cone([s * 0.2, -0.4, 0.06], [s * 0.2 + d * 0.22, -0.5, 0.32], 0.045, gold);
    }
    // arm, then the long finger that carries the wing
    const lead: Vec[] = [
      [s * 0.16, 0.8, 0.1],
      [s * 0.66, 1.16, 0.1],
      [s * 1.2, 1.58, 0.24],
      [s * 1.9, 1.84, 0.2],
      [s * 2.5, 1.86, 0.04],
    ];
    g.tube(
      lead.map((p, i) => [...p, 0.13 - i * 0.022, 0.13 - i * 0.022]),
      { ...gold, s: 6 },
    );
    const n = 12;
    const rows: Vec[][] = [];
    for (let i = 0; i <= n; i++) {
      const u = i / n;
      const t = u * (lead.length - 1);
      const k = Math.min(lead.length - 2, Math.floor(t));
      const p = lead[k].map((v, q) => v + (lead[k + 1][q] - v) * (t - k));
      // the lower edge hangs in bays between the ribs
      const reach = (1.72 - u * 1.5) * (1 - 0.2 * Math.abs(Math.sin(u * Math.PI * 4)));
      rows.push(
        [0, 0.34, 0.68, 1].map((v) => [
          p[0] - s * v * u * 0.25,
          p[1] - reach * 0.86 * v,
          p[2] - reach * 0.2 * v + Math.sin(v * Math.PI) * 0.1,
        ]),
      );
    }
    sheet(g, rows, () => ({
      m: M.METAL,
      cv: (_, j) => mix(GILT, COPPER, j / 3),
    }));
    for (const i of [3, 6, 9]) {
      g.tube(
        rows[i].map((p, j) => [p[0], p[1], p[2] + 0.02, 0.055 - j * 0.009, 0.055 - j * 0.009]),
        { ...gold, s: 4 },
      );
    }
  }
}

/** A wooden gallery around the tower, where flyers land. */
function gallery(g: Kit, y: number, r: number): void {
  g.cyl(0, y, 0, r, r, 0.13, { c: '#9a6434', m: M.WOOD, s: 24, bot: 1 });
  g.cyl(0, y - 0.02, 0, r * 1.02, r * 1.02, 0.12, { c: GILT, m: M.METAL, s: 24, open: 1 });
  for (let i = 0; i < 16; i++) {
    const a = ((i + 0.5) / 16) * TAU;
    const [u, v] = [Math.sin(a), Math.cos(a)];
    g.rod([u * r * 0.97, y + 0.1, v * r * 0.97], [u * r * 0.97, y + 0.36, v * r * 0.97], 0.03, {
      c: g.st.wood,
    });
    if (i % 2) {
      g.rod([u * r * 0.92, y, v * r * 0.92], [u * 0.8, y - 0.75, v * 0.8], 0.07, {
        c: '#784321',
        m: M.WOOD,
      });
    }
  }
  g.tube(
    Array.from({ length: 25 }, (_, i) => {
      const a = (i / 24) * TAU;
      return [Math.sin(a) * r * 0.97, y + 0.37, Math.cos(a) * r * 0.97, 0.035, 0.035];
    }),
    { c: GILT, m: M.METAL, s: 5 },
  );
}

export function sky(g: Kit): void {
  const y = terrace(
    g,
    [
      [4.8, 0.16],
      [4.3, 0.14, g.st.wall],
    ],
    { w: 1.2, near: 1.84, c: '#d8b27c' },
  );
  const eight = { s: 8, off: TAU / 16, flat: 1 };
  // an eight-sided hall, as wide as the ground allows
  g.cyl(0, y, 0, 1.98, 1.88, 1.6, g.W(eight));
  g.cyl(0, y + 1.58, 0, 2.02, 2.06, 0.14, g.T({ ...eight, bot: 1 }));
  g.cyl(0, y + 1.72, 0, 2.0, 0.98, 0.62, g.R(eight));
  for (let i = 0; i < 8; i++) {
    const a = (i * TAU) / 8;
    const [u, v] = [Math.sin(a), Math.cos(a)];
    if (i % 2) {
      g.at(
        0,
        y + 1.5,
        0,
        (k) => {
          k.at(0, 0, 1.77, (q) => q.banner(0, 0, 0, 0.78, 1.0), { rx: -0.058 });
          k.box(0, -0.02, 1.77, 0.92, 0.07, 0.07, { c: GILT, m: M.METAL });
        },
        { ry: a },
      );
    } else {
      arch(g, [u * 1.825, y, v * 1.825], a, 0.84, 1.22, {
        fill: g.st.wood,
        fillM: M.WOOD,
        round: true,
        r: 0.08,
        lit: 0.55,
      });
    }
    // ribs of stone carry the weight of the tower down to the corners of the hall
    const b = a + TAU / 16;
    const [p, q] = [Math.sin(b), Math.cos(b)];
    g.tube(
      spline([
        [p * 1.97, y + 1.66, q * 1.97, 0.1, 0.12],
        [p * 1.9, y + 2.05, q * 1.9, 0.09, 0.11],
        [p * 1.5, y + 2.6, q * 1.5, 0.08, 0.1],
        [p * 0.9, y + 2.85, q * 0.9, 0.08, 0.1],
      ]),
      { ...g.W(), s: 6 },
    );
    g.cone([p * 1.97, y + 2.0, q * 1.97], [p * 1.99, y + 2.5, q * 1.99], 0.09, {
      c: GILT,
      m: M.METAL,
    });
  }
  ruins(g, 3.2, y, 22, [g.st.wall, g.st.roof, GILT]);
  // beacons at the corners, low enough to hide nothing
  for (const [a, b] of corners) {
    g.cyl(a * 2.02, 0.1, b * 2.02, 0.3, 0.22, 0.8, g.W({ s: 10 }));
    g.cyl(a * 2.02, 0.88, b * 2.02, 0.3, 0.3, 0.08, { c: GILT, m: M.METAL, s: 10, bot: 1 });
    fire(g, a * 2.02, 0.95, b * 2.02, 1.15);
  }
  // the tower
  const deck = y + 3.05;
  const top = y + 4.05;
  g.cyl(0, y + 1.9, 0, 0.98, 0.78, top - y - 1.9, g.W({ s: 16 }));
  for (let i = 0; i < 8; i++) {
    const a = (i * TAU) / 8;
    arch(g, [Math.sin(a) * 0.84, deck + 0.14, Math.cos(a) * 0.84], a, 0.34, 0.68, {
      fill: g.st.glow,
      fillM: M.GLOW,
      round: true,
      r: 0.045,
    });
  }
  gallery(g, deck, 1.5);
  for (let i = 0; i < 4; i++) {
    g.at(0, deck, 0, (k) => k.banner(0, 0, 1.55, 0.62, 1.2), { ry: i * QUARTER });
  }
  g.cyl(0, top - 0.08, 0, 0.78, 1.08, 0.2, g.T({ s: 16 }));
  g.cyl(0, top + 0.12, 0, 1.08, 1.08, 0.08, { c: GILT, m: M.METAL, s: 16 });
  lathe(
    g,
    0,
    top + 0.18,
    0,
    [
      [0.96, 0],
      [0.9, 0.26],
      [0.62, 0.54],
      [0.34, 0.66],
      [0.3, 0.76],
    ],
    { c: g.st.roof, m: M.TILE, s: 20, ribs: 10 },
  );
  // a perch worth landing on
  g.cyl(0, top + 0.86, 0, 0.3, 0.46, 0.2, { c: GILT, m: M.METAL, s: 12 });
  g.cyl(0, top + 1.06, 0, 0.46, 0.4, 0.08, { c: COPPER, m: M.METAL, s: 12 });
  g.at(0, top + 1.72, 0, (k) => quetzal(k), { s: 1.22 });
}
