// Temples, schools, castles and wonders, and the scaffold around a building site.
import type { BuildingId } from '@tyrants/sim';
import { biped } from '../creatures/biped.ts';
import { BONE, GOLD, WOOD } from '../people/colours.ts';
import { M } from '../shape/channels.ts';
import { REX } from '../units/looks.ts';
import type { Layout } from './kit.ts';

export const great = {
  shrine(g) {
    g.plinth(2.8, 2.8, 0.12);
    g.box(0, 0.1, 0, 2.4, 0.14, 2.4, { c: g.st.base, m: M.STONE });
    g.hall(0, -0.25, 1.5, 1.5, 1.45, { door: 'z', dw: 0.5, dh: 0.98, rh: 0.8 });
    for (const x of [-0.95, -0.48, 0.48, 0.95]) {
      g.cyl(x, 0.22, 0.85, 0.085, 0.07, 0.95, g.W({ s: 8 }));
      g.box(x, 1.15, 0.85, 0.22, 0.07, 0.22, g.T());
    }
    g.box(0, 1.2, 0.85, 2.2, 0.12, 0.34, g.W());
    g.ball(0, 1.5, 0.85, 0.15, 0.2, 0.15, { c: '#f0a02c', m: M.GLOW, s: 8, k: 6 });
    for (const s of [1, -1]) {
      g.cyl(s * 1.15, 0.1, 1.1, 0.1, 0.15, 0.3, { c: g.st.base, m: M.STONE });
      g.ball(s * 1.15, 0.48, 1.1, 0.09, 0.14, 0.09, { c: g.st.glow, m: M.GLOW, s: 6, k: 5 });
    }
    for (const s of [1, -1]) {
      g.banner(s * 0.72, 1.1, 0.92, 0.22, 0.55);
    }
  },
  university(g) {
    g.plinth(2.8, 2.8, 0.1);
    g.hall(-0.3, -0.35, 1.9, 1.4, 1.4, { door: 'z', dw: 0.42, dh: 0.95, rh: 0.6 });
    g.tower(0.95, 0.75, 0.42, 2.1, { open: 1 });
    g.at(
      0.95,
      2.25,
      0.75,
      (k) => {
        k.rod([0, 0, 0], [0, 0.22, 0], 0.05, { c: WOOD });
        k.tube(
          [
            [0, 0.15, -0.3, 0.05, 0.05],
            [0, 0.3, 0.1, 0.065, 0.065],
            [0, 0.45, 0.5, 0.085, 0.085],
          ],
          { c: GOLD, m: M.METAL, s: 8 },
        );
      },
      { ry: 0.8 },
    );
    g.box(-0.75, 0.08, 0.95, 0.5, 0.26, 0.34, { c: WOOD, m: M.WOOD });
    g.box(-0.75, 0.34, 0.95, 0.3, 0.04, 0.22, { c: '#f0e6cc', r: [0, 0.3, 0] });
    g.banner(-0.95, 1.3, 0.36, 0.26, 0.5);
    g.banner(0.35, 1.3, 0.36, 0.26, 0.5);
  },
  castle(g) {
    g.plinth(3.9, 3.9, 0.15);
    const k = g.st.kind;
    for (const [x, z, w, d] of [
      [0, 1.45, 2.8, 0.4],
      [0, -1.45, 2.8, 0.4],
      [1.45, 0, 0.4, 2.8],
      [-1.45, 0, 0.4, 2.8],
    ]) {
      g.box(x, -0.6, z, w, 2.3, d, g.W());
      g.crenel(x, 1.68, z, w > 1 ? w : 0.3, d > 1 ? d : 0.3, 0.2, 0.1);
    }
    for (const [x, z, h] of [
      [-1.48, -1.48, 3.5],
      [1.48, -1.48, 3.1],
      [-1.48, 1.48, 2.7],
      [1.48, 1.48, 2.7],
    ]) {
      g.tower(x, z, 0.44, h, { cap: 0.95 });
    }
    g.box(0, -0.5, -0.15, 1.8, 3.7, 1.8, g.W({ t: 0.94 }));
    g.box(0, 3.15, -0.15, 1.9, 0.1, 1.9, g.T());
    if (k === 'dome') {
      g.crenel(0, 3.2, -0.15, 1.8, 1.8, 0.2, 0.1);
      g.cyl(0, 3.2, -0.15, 0.82, 0.8, 0.25, g.W({ s: 16 }));
      g.ball(0, 3.42, -0.15, 0.85, 0.85, 0.85, { half: 1, c: g.st.roof, s: 18, k: 8 });
      g.finial(0, 4.25, -0.15, 2.4);
    } else if (k === 'pagoda') {
      g.pagoda(0, 3.2, -0.15, 1.9, 1.9, 0.55, 0.5);
      g.box(0, 3.5, -0.15, 1.25, 0.75, 1.25, g.W());
      for (const a of [0, 1.57]) {
        g.win(Math.sin(a) * 0.63, 3.75, -0.15 + Math.cos(a) * 0.63, a);
      }
      g.pagoda(0, 4.2, -0.15, 1.3, 1.3, 0.9, 0.42);
      g.pagoda(0, 1.9, -0.15, 1.9, 1.9, 0.3, 0.35);
    } else {
      g.crenel(0, 3.22, -0.15, 1.8, 1.8, 0.22, 0.1);
      g.roof(0, 3.2, -0.15, 1.45, 1.45, 1.0);
      g.tower(-0.55, -0.7, 0.34, 4.3, { cap: 0.9 });
    }
    for (const [x, y] of [
      [-0.45, 1.9],
      [0.45, 1.9],
      [-0.45, 2.6],
      [0.45, 2.6],
      [0, 2.25],
    ]) {
      g.win(x, y, 0.73, 0, 0.11, 0.26);
      g.win(0.88, y, -0.15 + x, 1.57, 0.11, 0.26);
    }
    g.door(0, 0.1, 1.66, 0, 0.72, 1.15);
    for (const s of [1, -1]) {
      g.banner(s * 0.72, 1.55, 1.67, 0.34, 0.85);
    }
    g.banner(0, 3.05, 0.76, 0.5, 1.0);
    g.at(1.68, 1.55, 0, (q) => q.banner(0, 0, 0, 0.34, 0.85), { ry: 1.57 });
    g.pole(0, 4.3, -0.15, 1.35, 0.9);
    if (k === 'gothic') {
      for (const s of [1, -1]) {
        g.cyl(s * 1.0, 1.75, 1.45, 0.12, 0.16, 0.16, { c: '#2a2a30', m: M.METAL }).ball(
          s * 1.0,
          1.98,
          1.45,
          0.12,
          0.22,
          0.12,
          { c: '#7dff50', m: M.GLOW, s: 7, k: 5 },
        );
      }
    }
    if (k === 'spike' || k === 'norse') {
      for (const s of [1, -1]) {
        g.at(s * 0.0, 1.48, 1.72, (q) => {
          if (s > 0) {
            q.ball(0, 0, 0, 0.18, 0.15, 0.2, { c: BONE });
            for (const e of [1, -1]) {
              q.cone([e * 0.1, 0.08, 0.05], [e * 0.3, 0.35, 0.25], 0.05, { c: BONE });
            }
          }
        });
      }
    }
  },
  wonder(g) {
    g.box(0, -0.8, 0, 4.8, 1.05, 4.8, { c: g.st.base, m: M.STONE });
    g.box(0, 0.25, 0, 4.0, 0.4, 4.0, g.W());
    g.box(0, 0.65, 0, 3.2, 0.4, 3.2, { c: g.st.base, m: M.STONE });
    g.box(0, 1.05, 0, 2.5, 0.5, 2.7, g.W());
    g.box(0, 1.55, 0, 2.6, 0.1, 2.8, g.T());
    for (const x of [1, -1]) {
      for (const z of [1, -1]) {
        g.tower(x * 2.0, z * 2.0, 0.34, 2.8, { cap: 0.9 });
      }
    }
    g.at(
      0,
      1.62,
      0.15,
      (k) =>
        biped(k, {
          ...REX,
          base: '#d9a63a',
          belly: '#e8c469',
          dark: '#9a6a1c',
          limb: '#c9962f',
          mottle: 0.2,
          amt: 0.5,
          eye: '#ff5a20',
          m: M.METAL,
          cell: 0.045,
          headCell: 0.024,
        }),
      { s: 2.35 },
    );
    for (let i = 0; i < 6; i++) {
      g.box(0, 0.0 + i * 0.17, 2.5 - i * 0.16, 1.0, 0.18, 0.3, { c: g.st.base, m: M.STONE });
    }
    for (const s of [1, -1]) {
      g.banner(s * 0.85, 1.5, 1.38, 0.4, 0.5);
      g.cyl(s * 1.2, 0.62, 1.75, 0.12, 0.2, 0.34, { c: '#3a3230', m: M.METAL });
      g.ball(s * 1.2, 1.1, 1.75, 0.15, 0.28, 0.15, { c: g.st.glow, m: M.GLOW, s: 7, k: 5 });
    }
  },
  scaffold(g) {
    for (const x of [-0.46, 0, 0.46]) {
      for (const z of [-0.46, 0.46]) {
        g.rod([x, -0.3, z], [x, 0.8, z], 0.014, { c: '#a9814d', s: 4 });
      }
    }
    for (const x of [-0.46, 0.46]) {
      g.rod([x, -0.3, 0], [x, 0.8, 0], 0.014, { c: '#a9814d', s: 4 });
    }
    for (const y of [0.25, 0.6]) {
      for (const z of [-0.46, 0.46]) {
        g.rod([-0.5, y, z], [0.5, y, z], 0.012, { c: '#a9814d', s: 4 });
      }
      for (const x of [-0.46, 0.46]) {
        g.rod([x, y, -0.5], [x, y, 0.5], 0.012, { c: '#a9814d', s: 4 });
      }
      g.box(0, y, 0.46, 0.96, 0.015, 0.09, { c: '#8a6236', m: M.WOOD });
      g.box(0.46, y, 0, 0.09, 0.015, 0.96, { c: '#8a6236', m: M.WOOD });
    }
    g.box(0, -0.3, 0, 0.98, 0.32, 0.98, { c: '#7d6a4c', m: M.THATCH });
  },
} satisfies Partial<Record<BuildingId, Layout>> & Record<string, Layout>;
