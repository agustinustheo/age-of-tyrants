// The Jade Dynasty: a pagoda of six roofs, watched by two golden raptors.
import { biped } from '../../creatures/biped.ts';
import { M } from '../../shape/channels.ts';
import { NECK } from '../../units/looks.ts';
import type { Kit } from '../kit.ts';
import { arch, corners, fire, GILT, ruins, sides4, terrace } from './parts.ts';

/** The hide of a statue is painted darker than it is mixed. */
const SHINE = '#ffc92e';
const RED = '#8a2b22';

function guardian(g: Kit, x: number, y: number, z: number, ry: number, s = 0.84): void {
  g.box(x, y, z, 0.6, 0.34, 0.86, { c: g.st.base, m: M.STONE, r: [0, ry, 0] });
  g.at(
    x,
    y + 0.34,
    z,
    (k) =>
      biped(k, {
        base: SHINE,
        belly: SHINE,
        dark: '#e09a1c',
        back: SHINE,
        limb: SHINE,
        mottle: 0,
        amt: 0.1,
        head: 'raptor',
        hs: 1.3,
        sickle: 1,
        tail: 0.62,
        neck: NECK.raptor,
        eye: '#c0291c',
        clawC: GILT,
        m: M.METAL,
        cell: 0.075,
        headCell: 0.042,
      }),
    { s, ry },
  );
}

export function jade(g: Kit): void {
  const base = terrace(
    g,
    [
      [4.8, 0.16],
      [3.9, 0.18, '#a9a594'],
    ],
    { w: 1.15, near: 1.78, c: '#b9b5a4' },
  );
  // a red rail with golden knobs, left open for the stairs and the two who guard them
  sides4(g, (k, side) => {
    const w = 4.64;
    for (const s of side ? [1, -1] : []) {
      const a = s * 0.72;
      const b = (s * w) / 2;
      for (const h of [0.14, 0.28]) {
        k.rod([a, 0.16 + h, w / 2], [b, 0.16 + h, w / 2], 0.035, { c: RED, m: M.WOOD });
      }
      for (let i = 0; i <= 3; i++) {
        const x = a + ((b - a) * i) / 3;
        k.rod([x, 0.16, w / 2], [x, 0.5, w / 2], 0.045, { c: RED, m: M.WOOD });
        k.ball(x, 0.54, w / 2, 0.065, 0.065, 0.065, { c: GILT, m: M.METAL, s: 6, k: 4 });
      }
    }
  });
  let y = base;
  const tiers: [w: number, h: number][] = [
    [3.0, 1.45],
    [2.4, 0.98],
    [1.9, 0.88],
    [1.44, 0.8],
    [1.04, 0.74],
  ];
  tiers.forEach(([w, h], i) => {
    const last = i === tiers.length - 1;
    g.box(0, y - 0.1, 0, w, h + 0.1, w, g.W());
    g.box(0, y + h - 0.12, 0, w + 0.1, 0.12, w + 0.1, { c: RED, m: M.WOOD });
    const bays = i < 4 ? 3 : 1;
    sides4(g, (k) => {
      for (let p = 0; p <= bays; p++) {
        k.cyl((p / bays - 0.5) * w, y - 0.1, w / 2, 0.055, 0.05, h, { c: RED, m: M.WOOD, s: 6 });
      }
      for (let p = 0; p < bays; p++) {
        if (bays === 1 || p !== 1) {
          k.win(((p + 0.5) / bays - 0.5) * w, y + h * 0.28, w / 2, 0, 0.2, h * 0.34);
        }
      }
      if (i && !last) {
        // the colours of the player hang in the middle of every storey
        const tall = h * 0.78;
        k.banner(0, y + h - 0.14, w / 2 + 0.07, w * 0.27, tall * 0.84);
        k.box(0, y + h - 0.16, w / 2 + 0.07, w * 0.33, 0.06, 0.05, { c: GILT, m: M.METAL });
      }
      if (i) {
        // a gallery stands on the roof below
        k.box(0, y + 0.06, w / 2 + 0.1, w + 0.3, 0.05, 0.05, { c: RED, m: M.WOOD });
        k.box(0, y - 0.04, w / 2 + 0.07, w + 0.24, 0.05, 0.16, { c: g.st.wood, m: M.WOOD });
      }
    });
    const ov = 0.56 - i * 0.045;
    g.pagoda(0, y + h, 0, w, w, last ? 1.0 : 0.5, ov);
    for (const [a, b] of corners) {
      // a lantern under every corner
      const r = w / 2 + ov * 0.86;
      g.rod([a * r, y + h + 0.12, b * r], [a * r, y + h - 0.1, b * r], 0.024, { c: '#b88928' });
      g.ball(a * r, y + h - 0.13, b * r, 0.075, 0.1, 0.075, {
        c: '#ff9a3c',
        m: M.GLOW,
        s: 6,
        k: 4,
      });
    }
    y += h + (last ? 0.88 : 0.34);
  });
  // the mast with its rings
  g.rod([0, y, 0], [0, y + 1.1, 0], 0.035, { c: GILT, m: M.METAL });
  for (let i = 0; i < 5; i++) {
    const r = 0.17 - i * 0.022;
    g.cyl(0, y + 0.18 + i * 0.15, 0, r, r, 0.05, { c: GILT, m: M.METAL, s: 10, bot: 1 });
  }
  g.ball(0, y + 1.08, 0, 0.08, 0.1, 0.08, { c: GILT, m: M.METAL, s: 8, k: 5 });
  sides4(g, (k) => {
    arch(k, [0, base, 1.52], 0, 0.8, 1.15, {
      fill: RED,
      fillM: M.WOOD,
      frame: GILT,
      frameM: M.METAL,
      round: true,
      lit: 0.5,
    });
    for (const s of [1, -1]) {
      k.banner(s * 0.98, base + 1.24, 1.57, 0.6, 0.95);
      k.box(s * 0.98, base + 1.22, 1.55, 0.7, 0.06, 0.06, { c: GILT, m: M.METAL });
    }
  });
  g.flag(0, y + 1.0, 0, 0.95, 0.46);
  ruins(g, 2.7, base, 18, [g.st.wall, RED, g.st.roof]);
  guardian(g, -1.42, 0.16, 1.94, 0);
  guardian(g, 1.42, 0.16, 1.94, 0);
  fire(g, 2.16, 0.16, 0.9, 1.1);
  fire(g, 2.16, 0.16, -0.9, 1.1);
}
