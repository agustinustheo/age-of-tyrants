// The Frostfang Clans: a stave hall, roof over roof, between the tusks of giants.
import { horn } from '../../creatures/pieces.ts';
import { M } from '../../shape/channels.ts';
import { spline } from '../../shape/noise.ts';
import type { Vec } from '../../shape/types.ts';
import type { Kit } from '../kit.ts';
import { arch, corners, fire, GILT, QUARTER, ruins, sides4, terrace } from './parts.ts';

const SNOW = '#eef4f8';

/** A roof that leans against the storey above it, with snow on its upper half. */
function skirt(g: Kit, y: number, w: number, top: number, h: number): void {
  const k = top / w;
  const half = (1 + k) / 2;
  g.box(0, y, 0, w, h, w, g.R({ t: k }));
  g.box(0, y + h * 0.5 + 0.035, 0, w * half + 0.04, h * 0.5, w * half + 0.04, {
    c: SNOW,
    t: k / half,
  });
  g.box(0, y - 0.06, 0, w, 0.07, w, g.T());
  for (const [a, b] of corners) {
    const [x, z] = [(a * w) / 2, (b * w) / 2];
    g.cone([x, y - 0.02, z], [x, y - 0.42, z], 0.06, { c: '#cfe6f4' });
  }
}

/** A dragon's head on a long neck, leaning out from the end of a ridge. */
function prow(g: Kit, y: number, z: number, s: number): void {
  g.at(
    0,
    y,
    z,
    (k) => {
      const c = '#b9752f';
      k.tube(
        [
          [0, -0.3, -0.25, 0.1, 0.12],
          [0, 0.05, 0.05, 0.09, 0.11],
          [0, 0.42, 0.12, 0.08, 0.1],
          [0, 0.7, 0.22, 0.09, 0.11],
          [0, 0.72, 0.42, 0.08, 0.09],
          [0, 0.64, 0.66, 0.035, 0.04],
        ],
        { c: (t) => (t > 0.5 ? GILT : c), m: M.WOOD, s: 7 },
      );
      k.cone([0, 0.6, 0.36], [0, 0.46, 0.62], 0.045, { c, m: M.WOOD });
      for (const e of [1, -1]) {
        k.cone([e * 0.05, 0.78, 0.26], [e * 0.12, 1.02, 0.02], 0.035, { c: GILT, m: M.METAL });
        k.ball(e * 0.07, 0.75, 0.4, 0.025, 0.025, 0.025, { c: g.st.glow, m: M.GLOW, s: 5, k: 4 });
      }
    },
    { s },
  );
}

export function frost(g: Kit): void {
  const y = terrace(
    g,
    [
      [4.8, 0.16],
      [4.3, 0.14, '#93989d'],
    ],
    { w: 1.1, near: 1.98, c: '#a7abb0' },
  );
  ruins(g, 2.8, y, 18, [g.st.wall, g.st.roof, '#1c120c']);
  for (const [a, b] of corners) {
    // snow lies where nobody walks
    g.box(a * 1.75, 0.16, b * 2.27, 1.2, 0.06, 0.24, { c: SNOW });
    g.box(a * 2.27, 0.16, b * 1.6, 0.24, 0.06, 0.95, { c: SNOW });
  }
  const storey = (w: number, from: number, h: number, posts: number) => {
    g.box(0, from, 0, w, h, w, g.W());
    sides4(g, (k) => {
      for (let i = 0; i <= posts; i++) {
        k.cyl((i / posts - 0.5) * w, from, w / 2, 0.075, 0.065, h, { ...g.T(), s: 6 });
      }
    });
  };
  storey(3.1, y, 1.15, 4);
  skirt(g, y + 1.15, 3.75, 2.2, 0.8);
  storey(2.15, y + 1.8, 0.95, 3);
  skirt(g, y + 2.7, 2.75, 1.5, 0.72);
  // crossed gables, a dragon on every end
  const top = y + 3.3;
  storey(1.4, top, 0.55, 2);
  g.gable(0, top + 0.5, 0, 1.3, 1.7, 1.05, { x: false, ov: 0.14, bare: true });
  g.gable(0, top + 0.5, 0, 1.7, 1.3, 1.05, { x: true, ov: 0.14, bare: true });
  sides4(g, (k) => {
    prow(k, top + 1.5, 0.95, 0.98);
    k.win(0, top + 0.5, 0.86, 0, 0.16, 0.3);
    for (const s of [1, -1]) {
      k.win(s * 0.68, y + 2.1, 1.08, 0, 0.16, 0.3);
    }
    k.banner(0, y + 2.74, 1.2, 0.66, 0.78);
    k.box(0, y + 2.7, 1.18, 0.78, 0.07, 0.07, { c: GILT, m: M.METAL });
    // shields in the colour of the clan
    for (const x of [-1.24, -0.78, 0.78, 1.24]) {
      k.at(
        x,
        y + 0.66,
        1.63,
        (q) => {
          q.cyl(0, -0.02, 0, 0.3, 0.3, 0.05, { c: GILT, m: M.METAL, s: 14 });
          q.cyl(0, 0.02, 0, 0.26, 0.24, 0.06, { c: '#fff', team: 1, m: M.PLAIN, s: 14 });
          q.ball(0, 0.08, 0, 0.08, 0.05, 0.08, { c: GILT, m: M.METAL, s: 6, k: 4 });
        },
        { rx: QUARTER },
      );
    }
    k.gable(0, y + 0.95, 1.72, 0.95, 0.62, 0.55, { x: false, ov: 0.08, bare: true });
    for (const s of [1, -1]) {
      k.cyl(s * 0.42, y, 1.95, 0.07, 0.06, 1.0, { ...g.T(), s: 6 });
    }
    arch(k, [0, y, 1.6], 0, 0.62, 0.95, { fill: '#1c120c', round: true, lit: 0.62 });
  });
  // the needle
  g.box(0, top + 1.1, 0, 0.78, 1.2, 0.78, g.W());
  for (const a of [0, QUARTER, Math.PI, -QUARTER]) {
    g.win(Math.sin(a) * 0.39, top + 1.82, Math.cos(a) * 0.39, a, 0.18, 0.28);
  }
  g.cyl(0, top + 2.2, 0, 0.72, 0, 1.5, g.R({ s: 8, off: 0.39, bot: 1 }));
  g.cyl(0, top + 2.75, 0, 0.475, 0, 1.0, { c: SNOW, s: 8, off: 0.39 });
  g.finial(0, top + 3.65, 0, 1.4);
  // tusks at the corners
  for (const [a, b] of corners) {
    // each leans out and then winds the same way around the hall, so the nearest shows its curve too
    const at = (out: number, h: number, turn: number): Vec => [
      a * out + b * turn,
      h,
      b * out - a * turn,
    ];
    const line = [
      at(1.98, 0.1, 0),
      at(2.22, 0.8, -0.02),
      at(2.2, 1.6, 0.1),
      at(1.98, 2.35, 0.42),
      at(1.66, 2.85, 0.95),
    ];
    horn(g, line, 0.27, { c: '#e9dfc4', tip: '#fffaf0', one: 1, s: 9, n: 5, pow: 0.6 });
    const curve = spline(line, 5);
    for (const i of [2, 7]) {
      const r = 0.27 * Math.pow(1 - i / 20, 0.6) + 0.035;
      g.tube(
        [curve[i], curve[i + 1]].map((p) => [...p.slice(0, 3), r, r]),
        { c: GILT, m: M.METAL, s: 10 },
      );
    }
    fire(g, a * 0.85, y, b * 2.06, 0.95);
  }
  g.pole(0, top + 3.6, 0, 0.6, 1.1);
}
