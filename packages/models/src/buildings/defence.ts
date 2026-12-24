// Towers, walls and what breaks them.
import type { BuildingId } from '@tyrants/sim';
import { WOOD } from '../people/colours.ts';
import { M } from '../shape/channels.ts';
import type { Layout } from './kit.ts';

export const defence = {
  tower(g) {
    g.tower(0, 0, 0.4, 2.6, { cap: 0.7 });
    g.door(0, 0.02, 0.46, 0, 0.34, 0.92);
    g.banner(0, 2.35, 0.46, 0.24, 0.45);
  },
  palisade(g) {
    for (let i = 0; i < 4; i++) {
      for (let j = 0; j < 4; j++) {
        if (i === 0 || i === 3 || j === 0 || j === 3 || true) {
          const x = -0.38 + i * 0.253;
          const z = -0.38 + j * 0.253;
          if (Math.abs(x) < 0.2 && Math.abs(z) < 0.2) {
            continue;
          }
          const h = 0.95 + ((i * 3 + j * 5) % 4) * 0.05;
          g.cyl(x, -0.6, z, 0.12, 0.11, 0.6 + h, { c: '#7a5634', m: M.WOOD, s: 6 });
          g.cyl(x, h, z, 0.11, 0, 0.18, { c: '#a57c4c', s: 6 });
        }
      }
    }
    g.box(0, 0.5, 0, 1.0, 0.06, 1.0, { c: '#5a3d24', m: M.WOOD });
  },
  wall(g) {
    g.box(0, -0.7, 0, 1, 1.85, 1, g.W());
    g.crenel(0, 1.14, 0, 0.9, 0.9, 0.2, 0.1);
  },
  gate(g) {
    for (const s of [1, -1]) {
      g.box(s * 1.2, -0.6, 0, 0.58, 2.5, 0.95, g.W());
      g.cap(s * 1.2, 1.92, 0, 0.34, 0.5);
      g.win(s * 1.2, 1.2, 0.48, 0);
      g.banner(s * 1.2, 1.8, 0.49, 0.24, 0.42);
    }
    g.box(0, 1.62, 0, 1.9, 0.3, 0.7, g.W());
    g.crenel(0, 1.92, 0, 1.8, 0.62, 0.16, 0.08);
    for (let i = 0; i < 6; i++) {
      g.rod([-0.75 + i * 0.3, 1.3, 0.2], [-0.75 + i * 0.3, 1.66, 0.2], 0.025, {
        c: '#33302e',
        m: M.METAL,
      });
    }
    g.rod([-0.88, 1.42, 0.2], [0.88, 1.42, 0.2], 0.025, { c: '#33302e', m: M.METAL });
  },
  siege(g) {
    g.plinth(2.8, 2.8, 0.04);
    g.hall(-0.2, -0.7, 2.2, 1.25, 1.75, { door: 'z', dw: 1.1, dh: 1.45, rh: 0.55 });
    g.box(0.9, 0, 0.8, 0.6, 0.12, 0.9, { c: WOOD, m: M.WOOD });
    g.tube(
      [
        [0.9, 0.3, 0.4, 0.11, 0.11],
        [0.9, 0.36, 1.2, 0.085, 0.085],
        [0.9, 0.36, 1.24, 0.1, 0.1],
      ],
      { c: '#5f5a50', m: M.METAL },
    );
    for (const s of [1, -1]) {
      g.at(
        0.9 + s * 0.34,
        0.17,
        0.7,
        (k) => k.cyl(0, -0.025, 0, 0.2, 0.2, 0.05, { c: '#4a3220', m: M.WOOD, s: 10, bot: 1 }),
        { rz: 1.57 },
      );
    }
    for (let i = 0; i < 6; i++) {
      g.ball(
        -0.9 + (i % 3) * 0.22,
        0.11 + (i > 2 ? 0.17 : 0),
        0.85 + (i > 2 ? 0.1 : 0),
        0.11,
        0.11,
        0.11,
        {
          c: '#77736b',
          m: M.STONE,
          s: 6,
          k: 4,
        },
      );
    }
    g.logs(-0.1, 1.15, 3, 0.8);
    for (const x of [-1.0, 0.6]) {
      g.banner(x, 1.6, -0.06, 0.26, 0.5);
    }
    g.pole(1.3, 0, -1.2, 2.4, 0.5);
  },
} satisfies Partial<Record<BuildingId, Layout>> & Record<string, Layout>;
