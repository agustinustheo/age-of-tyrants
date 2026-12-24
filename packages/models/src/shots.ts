// Arrows and everything else that is shot or thrown.
import type { Missile } from '@tyrants/sim';
import { WOOD } from './people/colours.ts';
import { M } from './shape/channels.ts';
import type { Geo } from './shape/geo.ts';

export const SHOT = {
  arrow: (g) => {
    g.rod([0, 0, -0.2], [0, 0, 0.16], 0.012, { c: '#c9ad7a', s: 4 });
    g.cone([0, 0, 0.15], [0, 0, 0.25], 0.025, { c: '#d5dade', m: M.METAL });
    g.two(
      [
        [0, -0.03, -0.2],
        [0, 0.03, -0.2],
        [0, 0, -0.1],
      ],
      { c: '#f2ede0' },
    );
  },
  javelin: (g) => {
    g.rod([0, 0, -0.35], [0, 0, 0.3], 0.015, { c: WOOD, s: 4 });
    g.cone([0, 0, 0.28], [0, 0, 0.45], 0.03, { c: '#d5dade', m: M.METAL });
  },
  cannon: (g) => g.ball(0, 0, 0, 0.1, 0.1, 0.1, { c: '#1c1c1f', m: M.METAL, s: 7, k: 5 }),
  rock: (g) => g.ball(0, 0, 0, 0.14, 0.13, 0.14, { c: '#85817a', lump: 0.2, s: 6, k: 4 }),
  bomb: (g) => {
    g.ball(0, 0, 0, 0.14, 0.14, 0.14, { c: '#1c1c1f', m: M.METAL, s: 8, k: 6 });
    g.ball(0, 0.19, 0, 0.05, 0.05, 0.05, { c: '#ffc040', m: M.GLOW, s: 5, k: 4 });
  },
  fire: (g) => g.ball(0, 0, 0, 0.13, 0.13, 0.2, { c: '#ff8a20', m: M.GLOW, s: 6, k: 5 }),
} satisfies Record<Missile, (g: Geo) => unknown>;
