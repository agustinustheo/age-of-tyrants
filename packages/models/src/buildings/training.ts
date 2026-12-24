// Where soldiers, animals and goods come from.
import type { BuildingId } from '@tyrants/sim';
import { biped } from '../creatures/biped.ts';
import { STEEL, WHITE, WOOD } from '../people/colours.ts';
import { M } from '../shape/channels.ts';
import { NECK } from '../units/looks.ts';
import type { Layout } from './kit.ts';

export const training = {
  barracks(g) {
    g.plinth(2.8, 2.8, 0.05);
    g.hall(-0.35, -0.75, 2.0, 1.1, 1.35, { door: 'z', dw: 0.46, dh: 0.95, rh: 0.6 });
    g.tower(1.05, -0.85, 0.34, 2.05);
    g.fence(-1.35, 0.1, -1.35, 1.35);
    g.fence(-1.35, 1.35, 1.35, 1.35);
    g.fence(1.35, 1.35, 1.35, 0.1);
    for (const x of [-0.8, -0.2]) {
      g.rod([x, 0, 0.75], [x, 0.66, 0.75], 0.035, { c: WOOD });
      g.rod([x - 0.2, 0.48, 0.75], [x + 0.2, 0.48, 0.75], 0.025, { c: WOOD });
      g.ball(x, 0.75, 0.75, 0.09, 0.1, 0.09, { c: '#d9b46a', m: M.THATCH });
      g.cyl(x, 0.24, 0.75, 0.125, 0.11, 0.32, { c: '#cda75c', m: M.THATCH });
    }
    g.box(0.8, 0.05, 0.8, 0.7, 0.3, 0.08, { c: WOOD, m: M.WOOD });
    for (let i = 0; i < 5; i++) {
      g.rod([0.52 + i * 0.14, 0.05, 0.86], [0.52 + i * 0.14, 0.75, 0.78], 0.013, { c: WOOD });
      g.cone([0.52 + i * 0.14, 0.74, 0.78], [0.52 + i * 0.14, 0.9, 0.765], 0.025, {
        c: STEEL,
        m: M.METAL,
      });
    }
    for (const x of [-0.95, 0.25]) {
      g.banner(x, 1.25, -0.18, 0.26, 0.5);
    }
    g.pole(1.2, 0, 1.2, 2, 0.5);
  },
  range(g) {
    g.plinth(2.8, 2.8, 0.05);
    g.hall(-0.75, -0.4, 1.05, 1.8, 1.25, { door: 'x', dw: 0.4, dh: 0.92, rh: 0.5 });
    for (const z of [-0.9, 0, 0.85]) {
      g.at(
        1.1,
        0.05,
        z,
        (k) => {
          k.rod([-0.16, 0, 0.1], [0, 0.62, 0], 0.025, { c: WOOD });
          k.rod([0.16, 0, 0.1], [0, 0.62, 0], 0.025, { c: WOOD });
          k.at(
            0,
            0.42,
            0.02,
            (q) => {
              q.cyl(0, 0, 0, 0.25, 0.25, 0.06, { c: '#e8dcb8', m: M.THATCH, s: 14 });
              q.cyl(0, 0.06, 0, 0.18, 0.18, 0.008, { c: WHITE, team: 1, s: 14 });
              q.cyl(0, 0.068, 0, 0.1, 0.1, 0.008, { c: '#e8dcb8', s: 12 });
              q.cyl(0, 0.076, 0, 0.045, 0.045, 0.008, { c: '#b32a22', s: 8 });
              q.rod([0.05, 0.05, 0.03], [0.12, 0.36, 0.06], 0.01, { c: '#c9ad7a' });
            },
            { rx: 1.35 },
          );
        },
        { ry: -1.57 },
      );
    }
    g.fence(-0.2, 1.3, 1.35, 1.3);
    g.fence(-0.2, -1.3, 1.35, -1.3);
    g.banner(-0.2, 1.2, 0.35, 0.24, 0.4, {});
    g.pole(-1.25, 0, 1.25, 2, 0.5);
    g.barrel(-0.1, 0.95, 0.05);
    for (let i = 0; i < 4; i++) {
      g.rod([-0.1 + i * 0.03, 0.2, 0.95], [-0.13 + i * 0.06, 0.62, 0.95], 0.01, { c: '#c9ad7a' });
    }
  },
  stable(g) {
    g.plinth(2.8, 2.8, 0.04);
    g.hall(-0.3, -0.85, 2.1, 0.95, 1.55, { door: 'z', dw: 0.85, dh: 1.3, rh: 0.5 });
    g.fence(-1.35, -0.2, -1.35, 1.35);
    g.fence(-1.35, 1.35, 1.35, 1.35);
    g.fence(1.35, 1.35, 1.35, -0.6);
    for (const [x, z] of [
      [-0.8, 0.65],
      [0.85, 0.2],
    ]) {
      g.tube(
        Array.from({ length: 11 }, (_, i) => {
          const a = (i / 10) * 6.283;
          return [x + Math.sin(a) * 0.32, 0.12, z + Math.cos(a) * 0.32, 0.09, 0.08];
        }),
        { c: '#a8854a', m: M.THATCH, s: 6 },
      );
      for (let i = 0; i < 3; i++) {
        g.ball(
          x + Math.sin(i * 2.1) * 0.12,
          0.16,
          z + Math.cos(i * 2.1) * 0.12,
          0.085,
          0.12,
          0.085,
          { c: '#e9dfc2', s: 7, k: 5 },
        );
      }
    }
    g.at(
      0.1,
      0.04,
      0.75,
      (k) =>
        biped(k, {
          base: '#8a5030',
          belly: '#d8b98a',
          dark: '#2a1a14',
          head: 'raptor',
          hs: 1.15,
          sickle: 1,
          neck: NECK.raptor,
          m: M.SCALE,
          cell: 0.05,
          headCell: 0.025,
        }),
      { s: 0.58, ry: 1.9 },
    );
    g.pole(1.25, 0, 1.25, 2, 0.5);
    g.banner(-1.05, 1.45, -0.36, 0.24, 0.4);
  },
  aerie(g) {
    g.plinth(2.6, 2.6, 0.08);
    g.tower(-0.25, -0.3, 0.62, 2.6, { open: 1 });
    g.tower(0.85, 0.75, 0.34, 1.7, { open: 1 });
    g.box(0.35, 1.75, 0.25, 1.5, 0.06, 0.35, { c: g.st.wood, m: M.WOOD, r: [0, -0.75, 0] });
    const nest = (x: number, y: number, z: number, r: number) => {
      g.tube(
        Array.from({ length: 13 }, (_, i) => {
          const a = (i / 12) * 6.283;
          return [x + Math.sin(a) * r, y + 0.06, z + Math.cos(a) * r, 0.1, 0.09];
        }),
        { c: '#8f7040', m: M.THATCH, s: 6 },
      );
      for (let i = 0; i < 3; i++) {
        g.ball(
          x + Math.sin(i * 2.1) * r * 0.35,
          y + 0.1,
          z + Math.cos(i * 2.1) * r * 0.35,
          0.09,
          0.13,
          0.09,
          { c: '#e6d9bd', s: 7, k: 5 },
        );
      }
    };
    nest(-0.25, 2.66, -0.3, 0.48);
    nest(0.85, 1.74, 0.75, 0.25);
    for (const [a, l] of [
      [0.6, 1.15],
      [2.4, 1.05],
      [-1.9, 1.1],
    ]) {
      g.rod([-0.25, 2.2, -0.3], [-0.25 + Math.sin(a) * l, 2.32, -0.3 + Math.cos(a) * l], 0.05, {
        c: g.st.wood,
      });
      g.rod(
        [-0.25 + Math.sin(a) * 0.5, 1.7, -0.3 + Math.cos(a) * 0.5],
        [-0.25 + Math.sin(a) * l * 0.85, 2.3, -0.3 + Math.cos(a) * l * 0.85],
        0.03,
        { c: g.st.wood },
      );
    }
    g.rod([-0.25, 2.6, -0.3], [-0.25, 4.0, -0.3], 0.03, { c: WOOD });
    g.flag(-0.25, 3.98, -0.3, 0.9, 0.4);
    for (let i = 0; i < 8; i++) {
      const a = i * 0.55;
      g.box(-0.25 + Math.sin(a) * 0.78, 0.1 + i * 0.3, -0.3 + Math.cos(a) * 0.78, 0.28, 0.06, 0.2, {
        c: g.st.wood,
        m: M.WOOD,
        r: [0, a, 0],
      });
    }
    g.banner(-0.25, 1.9, 0.36, 0.34, 0.8);
    g.door(-0.25, 0.08, 0.4, 0, 0.38, 0.92);
    g.barrel(-1.1, 0.9, 0.06);
    g.crate(-0.85, 1.05, 0.22, 0.06);
  },
  blacksmith(g) {
    g.hall(-0.25, -0.25, 1.2, 1.15, 1.2, { door: 'x', dw: 0.38, dh: 0.92, rh: 0.42 });
    g.box(-0.6, 0.5, -0.55, 0.3, 1.7, 0.3, { c: g.st.base, m: M.STONE, t: 0.8 });
    g.box(0.62, 0, 0.5, 0.4, 0.32, 0.4, { c: g.st.base, m: M.STONE });
    g.box(0.62, 0.32, 0.5, 0.28, 0.05, 0.28, { c: '#ff7a1c', m: M.GLOW });
    g.cyl(-0.1, 0, 0.72, 0.1, 0.1, 0.2, { c: WOOD, m: M.WOOD });
    g.box(-0.1, 0.2, 0.72, 0.3, 0.09, 0.13, { c: '#3b3c40', m: M.METAL });
    g.cone([0.04, 0.25, 0.72], [0.22, 0.27, 0.72], 0.05, { c: '#3b3c40', m: M.METAL });
    g.box(-0.7, 0.1, 0.62, 0.34, 0.3, 0.05, { c: WOOD, m: M.WOOD });
    for (let i = 0; i < 3; i++) {
      g.box(-0.8 + i * 0.1, 0.14, 0.66, 0.025, 0.36, 0.012, { c: STEEL, m: M.METAL });
    }
    g.banner(-0.25, 1.15, 0.34, 0.2, 0.3);
  },
  market(g) {
    g.plinth(2.8, 2.8, 0.03);
    g.hall(-0.7, -0.8, 1.1, 0.95, 1.2, { door: 'z', dw: 0.38, dh: 0.92 });
    const stall = (x: number, z: number, t: string | null, ry: number) =>
      g.at(
        x,
        0,
        z,
        (k) => {
          for (const a of [-0.42, 0.42]) {
            for (const b of [-0.28, 0.28]) {
              k.rod([a, 0, b], [a, b > 0 ? 1.0 : 1.2, b], 0.025, { c: WOOD });
            }
          }
          k.box(0, 0.05, 0.12, 0.8, 0.34, 0.3, { c: '#8a6236', m: M.WOOD });
          for (let i = 0; i < 6; i++) {
            const a = -0.5 + i / 6;
            const b = a + 1 / 6;
            k.two(
              [
                [a, 0.98, 0.4],
                [b, 0.98, 0.4],
                [b, 1.24, -0.36],
                [a, 1.24, -0.36],
              ],
              { c: i % 2 ? '#f0e6cc' : t || WHITE, team: i % 2 || t ? 0 : 1, m: M.CLOTH },
            );
          }
          for (let i = 0; i < 5; i++) {
            k.ball(-0.3 + i * 0.15, 0.44, 0.12, 0.06, 0.06, 0.06, {
              c: ['#c4452a', '#d9a429', '#6d8a34', '#8a4fa0', '#d9cfae'][i],
              s: 6,
              k: 4,
            });
          }
        },
        { ry },
      );
    stall(0.65, -0.75, null, 0);
    stall(-0.75, 0.7, '#2b8f88', 0.2);
    stall(0.6, 0.65, '#c98a2b', -0.25);
    g.barrel(0, -0.05, 0.02);
    g.crate(0.05, 0.2, 0.22, 0.02);
    g.pole(0, 0, 0, 2.1, 0.5);
  },
} satisfies Partial<Record<BuildingId, Layout>> & Record<string, Layout>;
