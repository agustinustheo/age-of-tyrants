// The Ivory Sultanate: a palace under one great dome, between four minarets.
import { M } from '../../shape/channels.ts';
import type { Kit } from '../kit.ts';
import { arch, corners, GILT, lathe, onion, QUARTER, ruins, sides4, terrace } from './parts.ts';

const MARBLE = '#f3e6c8';

function minaret(g: Kit, x: number, z: number): void {
  const w = { c: MARBLE, m: M.STONE, s: 12 };
  g.box(x, 0.2, z, 0.66, 0.5, 0.66, { c: g.st.base, m: M.STONE });
  g.cyl(x, 0.6, z, 0.26, 0.21, 2.4, w);
  for (const [y, r] of [
    [1.75, 0.35],
    [2.95, 0.33],
  ]) {
    g.cyl(x, y - 0.14, z, 0.2, r, 0.14, { ...w, c: g.st.trim });
    g.cyl(x, y, z, r, r, 0.07, w);
    g.cyl(x, y + 0.07, z, r * 1.02, r * 1.02, 0.045, { c: GILT, m: M.METAL, s: 12 });
  }
  for (const a of [0, QUARTER, Math.PI, -QUARTER]) {
    g.at(x, 2.8, z, (k) => k.banner(0, 0, 0.27, 0.3, 0.85), { ry: a });
  }
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * 6.2832;
    g.cyl(x + Math.sin(a) * 0.17, 3.05, z + Math.cos(a) * 0.17, 0.03, 0.03, 0.34, { ...w, s: 5 });
  }
  g.cyl(x, 3.05, z, 0.1, 0.1, 0.34, { c: g.st.glow, m: M.GLOW, s: 6 });
  g.cyl(x, 3.37, z, 0.27, 0.27, 0.06, w);
  onion(g, x, 3.43, z, 0.27, { s: 12 });
}

export function ivory(g: Kit): void {
  const y = terrace(
    g,
    [
      [4.8, 0.16, '#b4935c'],
      [4.3, 0.14, MARBLE],
      [3.9, 0.14],
    ],
    { w: 1.3, near: 1.75, c: MARBLE },
  );
  const wall = { c: MARBLE, m: M.STONE };
  g.box(0, y, 0, 3.0, 1.75, 3.0, wall);
  g.box(0, y + 1.75, 0, 3.14, 0.12, 3.14, { c: g.st.trim, m: M.STONE });
  g.crenel(0, y + 1.87, 0, 3.0, 3.0, 0.16, 0.08);
  sides4(g, (k) => {
    // the gate house, higher than the wall, with a deep blue arch
    k.box(0, y, 1.5, 1.44, 2.25, 0.36, wall);
    k.box(0, y + 2.25, 1.5, 1.54, 0.1, 0.44, { c: GILT, m: M.METAL });
    arch(k, [0, y + 0.02, 1.69], 0, 1.04, 1.95, {
      fill: '#155753',
      fillM: M.TILE,
      frame: GILT,
      frameM: M.METAL,
      lit: 0.46,
    });
    for (const s of [1, -1]) {
      k.banner(s * 1.11, y + 1.66, 1.53, 0.5, 1.15);
      k.box(s * 1.11, y + 1.64, 1.53, 0.6, 0.06, 0.06, { c: GILT, m: M.METAL });
    }
  });
  for (const [a, b] of corners) {
    const [x, z] = [a * 1.12, b * 1.12];
    for (const [u, v] of corners) {
      g.cyl(x + u * 0.2, y + 1.87, z + v * 0.2, 0.045, 0.04, 0.46, { ...wall, s: 6 });
    }
    g.cyl(x, y + 2.33, z, 0.36, 0.36, 0.07, { ...wall, s: 12 });
    onion(g, x, y + 2.4, z, 0.33, { s: 12 });
    minaret(g, a * 2.06, b * 2.06);
  }
  // the drum, a band in the colour of the player, and the dome high above everything else
  g.cyl(0, y + 1.87, 0, 1.18, 1.12, 1.3, { ...wall, s: 20 });
  for (let i = 0; i < 12; i++) {
    const a = ((i + 0.5) / 12) * 6.2832;
    arch(g, [Math.sin(a) * 1.15, y + 2.05, Math.cos(a) * 1.15], a, 0.28, 0.6, {
      fill: g.st.glow,
      fillM: M.GLOW,
      r: 0.03,
    });
  }
  const band = y + 2.78;
  g.cyl(0, band, 0, 1.2, 1.2, 0.36, { c: '#fff', team: 1, m: M.CLOTH, s: 24 });
  for (const h of [band - 0.06, band + 0.34]) {
    g.cyl(0, h, 0, 1.26, 1.26, 0.08, { c: GILT, m: M.METAL, s: 24, bot: 1 });
  }
  const dome = band + 0.42;
  onion(g, 0, dome, 0, 1.4, { s: 28, ribs: 12 });
  lathe(
    g,
    0,
    dome + 2.19,
    0,
    [
      [0.32, 0],
      [0.21, 0.12],
      [0.075, 0.3],
      [0.05, 0.4],
    ],
    { c: GILT, m: M.METAL, s: 10 },
  );
  g.flag(0, dome + 3.0, 0, 0.9, 0.46);
  ruins(g, 2.5, y, 18, [MARBLE, g.st.base, g.st.roof]);
}
