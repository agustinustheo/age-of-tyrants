// The Iron Dominion: a black forge with the largest jaws in the field for a gate.
import { horn, teeth } from '../../creatures/pieces.ts';
import type { Frame } from '../../creatures/pieces.ts';
import { Sculpt } from '../../sculpt/sculpt.ts';
import { M } from '../../shape/channels.ts';
import { col, mix } from '../../shape/colour.ts';
import { noise, smooth } from '../../shape/noise.ts';
import type { Vec } from '../../shape/types.ts';
import type { Kit } from '../kit.ts';
import { corners, fire, flames, ruins, sides4, terrace } from './parts.ts';

const STEEL = '#a3a2ac';
const SOOT = '#26242a';
const EMBER = '#ff6a1c';
/** Darker than the rims, so that teeth and fire stand out. */
const FORGED = '#84838e';

/** The head of a tyrant, cast in iron, with a furnace for a throat. */
function maw(g: Kit): void {
  const S = new Sculpt();
  const W: Frame = Object.assign((p: Vec) => p, { s: 1 });
  S.chain(
    [
      [0, 0.4, -0.5, 0.52, 0.44],
      [0, 0.46, -0.05, 0.54, 0.42],
      [0, 0.42, 0.35, 0.42, 0.34],
      [0, 0.3, 0.85, 0.34, 0.26],
      [0, 0.24, 1.25, 0.24, 0.2],
    ],
    { k: 0.06, sq: 1 },
  )
    .chain(
      [
        [0.3, 0.82, -0.3, 0.1, 0.1],
        [0.43, 0.84, 0.1, 0.12, 0.1],
        [0.32, 0.72, 0.5, 0.08, 0.08],
        [0.16, 0.5, 1.0, 0.06, 0.06],
      ],
      { k: 0.05 },
    )
    .ell([0.52, 0.62, 0.2], [0.14, 0.1, 0.15], { cut: 1, k: 0.02 })
    .ell([0.2, 0.42, 1.24], [0.07, 0.05, 0.09], { cut: 1, k: 0.02 })
    .chain(
      [
        [0, -0.12, -0.5, 0.5, 0.34],
        [0, -0.3, 0.0, 0.47, 0.22],
        [0, -0.52, 0.55, 0.37, 0.15],
        [0, -0.66, 1.1, 0.27, 0.13],
      ],
      { k: 0.05, sq: 1 },
    );
  for (const s of [1, -1]) {
    // the hinge of the jaw, and the muscle that shuts it
    S.chain(
      [
        [s * 0.45, 0.42, 0.0, 0.11, 0.14],
        [s * 0.47, 0.08, 0.16, 0.09, 0.17],
        [s * 0.43, -0.26, 0.14, 0.1, 0.16],
      ],
      { k: 0.08 },
    );
  }
  const iron = col(FORGED);
  const soot = col(SOOT);
  const hot = col('#b43a12');
  S.mesh(
    g,
    [[0.75], [-1.05, 1.05], [-0.7, 1.55]],
    0.045,
    (x, y, z, _nx, ny, _nz, _sk, ao) => {
      const inside = (y < 0.25 && ny < -0.4) || (y < -0.1 && ny > 0.5 && Math.abs(x) < 0.34);
      const c = mix(iron, soot, smooth(0.95, 0.35, ao) * 0.9 + noise(x * 6, y * 6, z * 6) * 0.25);
      return inside ? mix(hot, c, smooth(-0.2, 1.1, z)) : c;
    },
    { m: M.METAL },
  );
  g.ball(0, -0.12, 0.3, 0.34, 0.25, 0.5, { c: EMBER, m: M.GLOW, s: 10, k: 7 });
  for (const s of [1, -1]) {
    g.ball(s * 0.43, 0.62, 0.22, 0.1, 0.085, 0.14, { c: '#ffb03a', m: M.GLOW, s: 10, k: 7 });
    // a heavy brow, so that it scowls
    g.tube(
      [
        [s * 0.5, 0.84, -0.02, 0.06, 0.05],
        [s * 0.52, 0.75, 0.2, 0.075, 0.055],
        [s * 0.4, 0.64, 0.46, 0.05, 0.045],
      ],
      { c: SOOT, m: M.METAL, s: 7 },
    );
  }
  const bone = '#e8dec2';
  const up = [
    [0.38, 0.13, 0.42],
    [0.32, 0.1, 0.75],
    [0.25, 0.08, 1.1],
    [0.06, 0.08, 1.45],
  ];
  const low = [
    [0.35, -0.36, 0.42],
    [0.31, -0.4, 0.7],
    [0.22, -0.52, 1.08],
    [0.05, -0.55, 1.3],
  ];
  teeth(g, W, up, 9, 0.27, -1, 0.055, {}, bone);
  teeth(g, W, low, 8, 0.21, 1, 0.05, {}, bone);
  // a crest of horns, riveted on
  for (const [x, y, z, l] of [
    [0.24, 0.86, 0.06, 0.85],
    [0.47, 0.76, 0.02, 0.62],
    [0.56, 0.45, 0, 0.42],
  ]) {
    horn(
      g,
      [
        [x, y, z],
        [x * 1.5, y + l * 0.45, z + l * 0.06],
        [x * 1.75, y + l, z - l * 0.2],
      ],
      0.1,
      { c: SOOT, tip: '#e8dec2', m: M.METAL, s: 7 },
    );
  }
}

/** A sloping storey with an iron rim and spikes along it. */
function storey(g: Kit, y: number, w: number, h: number, t: number): void {
  const top = w * t;
  g.box(0, y, 0, w, h, w, g.W({ t }));
  g.box(0, y + h - 0.1, 0, top + 0.12, 0.14, top + 0.12, { c: STEEL, m: M.METAL });
  const n = Math.round(top / 0.42);
  sides4(g, (k) => {
    for (let i = 0; i < n; i++) {
      const x = ((i + 0.5) / n - 0.5) * top;
      k.cone([x, y + h, top / 2], [x, y + h + 0.3, top / 2 + 0.16], 0.055, {
        c: STEEL,
        m: M.METAL,
      });
    }
  });
}

export function iron(g: Kit): void {
  const y = terrace(
    g,
    [
      [4.8, 0.16],
      [4.35, 0.16, g.st.wall],
    ],
    { w: 0.9, near: 1.78, c: '#5d5c62' },
  );
  ruins(g, 2.9, y, 18, [g.st.wall, '#3a383f', STEEL]);
  storey(g, y, 3.5, 1.45, 0.86);
  storey(g, y + 1.45, 2.45, 1.35, 0.84);
  storey(g, y + 2.8, 1.6, 1.25, 0.86);
  // fire shows through the slits of the walls
  sides4(g, (k, side) => {
    for (const [x, h, z, w, tall] of [
      [-1.08, y + 0.3, 1.7, 0.16, 0.72],
      [1.08, y + 0.3, 1.7, 0.16, 0.72],
      [-0.55, y + 1.75, 1.18, 0.14, 0.6],
      [0.55, y + 1.75, 1.18, 0.14, 0.6],
      [-0.28, y + 3.1, 0.77, 0.12, 0.55],
      [0.28, y + 3.1, 0.77, 0.12, 0.55],
    ]) {
      k.at(
        x,
        h,
        z,
        (q) => {
          q.box(0, -0.05, 0, w + 0.12, tall + 0.1, 0.1, { c: STEEL, m: M.METAL });
          q.box(0, 0, 0.03, w, tall, 0.1, { c: EMBER, m: M.GLOW });
        },
        { rx: -0.13 },
      );
    }
    if (side) {
      k.at(0, y + 1.38, 1.55, (q) => q.banner(0, 0, 0, 0.72, 1.05), { rx: -0.15 });
    }
    // at the front the head is in the way, so the cloth hangs higher
    if (side) {
      k.at(0, y + 2.68, 1.08, (q) => q.banner(0, 0, 0, 0.62, 0.95), { rx: -0.13 });
    } else {
      k.at(0, y + 3.98, 0.76, (q) => q.banner(0, 0, 0, 0.34, 0.85), { rx: -0.09 });
    }
    for (const s of [1, -1]) {
      k.at(s * 2.0, 1.78, 2.27, (q) => q.banner(0, 0, 0, 0.36, 1.0), { rx: -0.04 });
    }
  });
  // the crown, and the fire it holds
  const top = y + 4.05;
  g.cyl(0, top, 0, 0.72, 0.84, 0.3, { c: STEEL, m: M.METAL, s: 12 });
  flames(g, 0, top + 0.35, 0, 0.62, '#f04a0c', 8);
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) / 8) * 6.2832;
    const at = (r: number, h: number): Vec => [Math.sin(a) * r, top + h, Math.cos(a) * r];
    horn(g, [at(0.76, 0.1), at(1.12, 0.6), at(1.05, 1.25), at(0.72, 1.85)], 0.13, {
      c: '#3a383f',
      tip: STEEL,
      m: M.METAL,
      one: 1,
      s: 7,
    });
  }
  // horned pylons at the corners
  for (const [a, b] of corners) {
    const [x, z] = [a * 2.0, b * 2.0];
    g.box(x, 0.2, z, 0.62, 1.7, 0.62, g.W({ t: 0.78 }));
    g.box(x, 1.84, z, 0.6, 0.14, 0.6, { c: STEEL, m: M.METAL });
    const at = (d: number, h: number): Vec => [x + a * d, h, z + b * d];
    horn(g, [at(0, 1.9), at(0.16, 2.4), at(0.1, 2.85), at(-0.14, 3.3)], 0.19, {
      c: '#3a383f',
      tip: STEEL,
      m: M.METAL,
      one: 1,
      s: 8,
    });
  }
  g.at(0, y + 1.1, 1.42, (k) => maw(k), { s: [1.26, 1.2, 0.9] });
  for (const s of [1, -1]) {
    fire(g, s * 1.25, 0.32, 2.0, 1.15);
    fire(g, 2.0, 0.32, s * 1.25, 1.15);
  }
}
