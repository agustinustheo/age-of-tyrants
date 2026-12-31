// Ships. y = 0 is the waterline.
import type { UnitId } from '@tyrants/sim';
import { BRONZE, GOLD, WHITE, WOOD } from '../people/colours.ts';
import { human } from '../people/human.ts';
import { A, M } from '../shape/channels.ts';
import { shade } from '../shape/colour.ts';
import type { Geo } from '../shape/geo.ts';
import type { Colour, Flag, Vec } from '../shape/types.ts';
import type { Draw } from './scale.ts';
import { sized } from './scale.ts';

function hull(
  g: Geo,
  L: number,
  W: number,
  H: number,
  o: { c?: Colour; sheer?: number } = {},
): Vec[] {
  const n = 10;
  const c = o.c || '#6b4526';
  const st: Vec[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const z = (t - 0.5) * L;
    const w =
      (W / 2) *
      Math.pow(Math.sin(Math.PI * Math.min(0.97, Math.max(0.0, t * 0.82 + 0.13))), 0.55) *
      (t > 0.97 ? 0.12 : 1);
    const sheer = H * (1 + Math.pow(Math.abs(t - 0.45) * 1.9, 2.2) * (o.sheer ?? 0.55));
    st.push([w, sheer, z]);
  }
  const B = [A.BOB, 0, 0, 0];
  for (let i = 0; i < n; i++) {
    const [w, h, z] = st[i];
    const [w2, h2, z2] = st[i + 1];
    for (const s of [1, -1]) {
      const q = (a: Edge, b: Edge, cc: Colour, tm: number): void => {
        const p = [
          [s * w * a[0], a[1](h), z],
          [s * w2 * a[0], a[1](h2), z2],
          [s * w2 * b[0], b[1](h2), z2],
          [s * w * b[0], b[1](h), z],
        ];
        g.face(s > 0 ? p.reverse() : p, { c: cc, team: tm, m: M.WOOD, a: B });
      };
      q([0.35, () => -0.22], [0.85, (h) => h * 0.35], shade(c, 0.75), 0);
      q([0.85, (h) => h * 0.35], [1, (h) => h * 0.8], c, 0);
      q([1, (h) => h * 0.8], [1.03, (h) => h], WHITE, 1);
    }
    g.face(
      [
        [-w, h * 0.72, z],
        [-w2, h2 * 0.72, z2],
        [w2, h2 * 0.72, z2],
        [w, h * 0.72, z],
      ],
      { c: '#8c6238', m: M.WOOD, a: B },
    );
    for (const s of [1, -1]) {
      const p = [
        [s * w, h, z],
        [s * w2, h2, z2],
        [s * w2, h2 * 0.72, z2],
        [s * w, h * 0.72, z],
      ];
      g.face(s > 0 ? p.reverse() : p, { c: shade(c, 0.7), m: M.WOOD, a: B });
    }
  }
  const a = st[0];
  g.face(
    [
      [a[0], a[1], a[2]],
      [-a[0], a[1], a[2]],
      [-a[0] * 0.35, -0.22, a[2]],
      [a[0] * 0.35, -0.22, a[2]],
    ].reverse(),
    { c, m: M.WOOD, a: B },
  );
  return st;
}

function sail(
  g: Geo,
  y: number,
  z: number,
  w: number,
  h: number,
  o: { stripe?: boolean; full?: Flag } = {},
): void {
  const B = [A.SAIL, 0, 0, 0];
  const n = 5;
  const m = 4;
  const P = (i: number, j: number): Vec => {
    const u = i / n - 0.5;
    const v = j / m;
    return [
      u * w * (1 - v * 0.1),
      y + v * h,
      z + Math.sin((i / n) * Math.PI) * Math.sin(v * Math.PI * 0.85 + 0.3) * h * 0.28,
    ];
  };
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < m; j++) {
      const st = i % 2 === 0;
      const cc = o.stripe === false ? '#e6dabb' : '#efe5cb';
      g.two([P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1)], {
        c: cc,
        team: st || o.full ? 1 : 0,
        m: M.CLOTH,
        a: B,
        w: [1, 1, 1, 1],
      });
    }
  }
  g.rod([-w / 2, y + h, z], [w / 2, y + h, z], 0.025, { c: WOOD });
}

const mast = (g: Geo, z: number, h: number, r = 0.035): Geo =>
  g.rod([0, 0.1, z], [0, h, z], r, { r1: r * 0.6, c: '#54351b' });

const oars = (g: Geo, n: number, x: number, y: number, L: number, z0: number): void => {
  for (let i = 0; i < n; i++) {
    for (const s of [1, -1]) {
      const z = z0 - i * L;
      g.rod([s * x, y, z], [s * (x + 0.55), -0.12, z - 0.08], 0.014, {
        c: '#a57c48',
        a: [A.OAR, s * x, y, z, s],
      });
      g.box(s * (x + 0.55), -0.16, z - 0.08, 0.1, 0.02, 0.07, {
        c: '#a57c48',
        a: [A.OAR, s * x, y, z, s],
      });
    }
  }
};

export const ships = {
  fishingShip: sized('fishingShip', (g, p) => {
    hull(g, 1.5, 0.62, 0.24, { c: '#7a5230' });
    mast(g, 0.1, 1.1);
    sail(g, 0.42, 0.12, 0.62, 0.55);
    g.at(0, 0.15, -0.45, (k) => human(k, { still: 1, helm: 'straw', weapon: 'none' }), { s: p });
    g.cyl(0, 0.16, -0.1, 0.16, 0.2, 0.1, { c: '#b98d4b', m: M.THATCH });
  }),
  transport: sized('transport', (g, p) => {
    hull(g, 2.3, 1.05, 0.4, { c: '#6b4526', sheer: 0.5 });
    mast(g, 0.05, 2.0, 0.05);
    sail(g, 0.7, 0.08, 1.25, 1.05);
    g.box(0, 0.3, -0.8, 0.7, 0.34, 0.45, { c: '#7a5230', m: M.WOOD });
    oars(g, 4, 0.5, 0.28, 0.32, 0.6);
    g.rod([0, 0.6, -0.98], [0, 1.25, -1.05], 0.016, { c: WOOD });
    for (const [x, z, ry] of [
      [0.22, 0.55, 0.3],
      [-0.24, 0.3, -0.5],
      [0, -0.42, 0],
    ]) {
      g.at(
        x,
        0.29,
        z,
        (k) => human(k, { still: 1, weapon: 'none', helm: 'cap', legs: '#5c4c38' }),
        { s: p, ry },
      );
    }
    g.flag(0, 1.24, -1.05, 0.5, 0.22);
  }),
  galley: sized('galley', (g, p) => {
    hull(g, 2.35, 0.82, 0.36, { c: '#5e3c22', sheer: 0.8 });
    mast(g, 0.05, 1.95, 0.045);
    sail(g, 0.68, 0.08, 1.1, 1.0);
    oars(g, 5, 0.4, 0.25, 0.28, 0.62);
    g.cone([0, 0.12, 1.12], [0, 0.1, 1.55], 0.07, { c: BRONZE, m: M.METAL });
    for (const [x, z] of [
      [0.15, 0.6],
      [-0.15, 0.45],
      [0.12, -0.5],
      [-0.12, -0.7],
    ]) {
      g.at(x, 0.26, z, (k) => human(k, { still: 1, weapon: 'bow', helm: 'kettle' }), { s: p });
    }
    g.tube(
      [
        [0, 0.45, 1.1, 0.05, 0.06],
        [0, 0.8, 1.25, 0.04, 0.05],
        [0, 0.98, 1.42, 0.05, 0.05],
        [0, 0.94, 1.62, 0.015, 0.02],
      ],
      { c: GOLD, m: M.METAL },
    );
    for (let i = 0; i < 5; i++) {
      for (const s of [1, -1]) {
        g.at(
          s * 0.425,
          0.36,
          0.5 - i * 0.26,
          (k) => k.cyl(0, 0, 0, 0.1, 0.1, 0.02, { team: 1, c: WHITE, s: 8 }),
          { rz: -s * 1.5 },
        );
      }
    }
  }),
  galley2: sized('galley', (g, p) => warship(g, p, false)),
  galley3: sized('galley', (g, p) => warship(g, p, true)),
  fireShip: sized('fireShip', (g, p) => {
    hull(g, 1.9, 0.72, 0.34, { c: '#4b2f1c', sheer: 0.7 });
    mast(g, -0.25, 1.5);
    sail(g, 0.55, -0.22, 0.85, 0.75, { full: 1 });
    g.cyl(0, 0.26, 0.42, 0.14, 0.17, 0.3, { c: BRONZE, m: M.METAL });
    g.tube(
      [
        [0, 0.5, 0.5, 0.06, 0.06],
        [0, 0.56, 0.8, 0.05, 0.05],
        [0, 0.52, 1.12, 0.08, 0.08],
      ],
      { c: BRONZE, m: M.METAL },
    );
    g.ball(0, 0.54, 1.16, 0.08, 0.08, 0.1, { c: '#ff8a20', m: M.GLOW, k: 5 });
    oars(g, 3, 0.35, 0.24, 0.3, 0.2);
    g.at(0, 0.26, 0.12, (k) => human(k, { still: 1, helm: 'cap', weapon: 'none' }), { s: p });
  }),
  cannonGalleon: sized('cannonGalleon', (g, p) => {
    hull(g, 2.7, 1.0, 0.52, { c: '#5a3820', sheer: 0.75 });
    mast(g, 0.3, 2.4, 0.055);
    sail(g, 0.95, 0.34, 1.2, 0.8);
    sail(g, 1.8, 0.34, 0.85, 0.5, { full: 1 });
    mast(g, -0.65, 1.95, 0.045);
    sail(g, 0.95, -0.62, 0.95, 0.8);
    g.box(0, 0.45, -1.0, 0.8, 0.45, 0.5, { c: '#6b4526', m: M.WOOD });
    for (const z of [-0.3, 0.05, 0.4]) {
      for (const s of [1, -1]) {
        g.rod([s * 0.42, 0.42, z], [s * 0.64, 0.44, z], 0.055, { c: '#26262a', m: M.METAL, s: 7 });
      }
    }
    g.tube(
      [
        [0, 0.52, 0.75, 0.1, 0.1],
        [0, 0.6, 1.45, 0.07, 0.07],
        [0, 0.6, 1.5, 0.09, 0.09],
      ],
      { c: BRONZE, m: M.METAL, a: [A.RECOIL, 0, 0, 0] },
    );
    g.flag(0, 2.55, 0.3, 0.6, 0.25);
    for (const [x, z, ry] of [
      [0.24, -0.12, 0.6],
      [-0.24, 0.2, -0.6],
      [0.22, 0.55, 0.3],
    ]) {
      g.at(
        x,
        0.38,
        z,
        (k) => human(k, { still: 1, weapon: 'none', helm: 'kettle', armour: '#5a5a52' }),
        { s: p, ry },
      );
    }
  }),
} satisfies Partial<Record<UnitId, Draw>> & Record<string, Draw>;

/** A small fort of planks on the deck, with gaps to shoot through and shields along the sides. */
function castle(g: Geo, y: number, z: number, w: number, h: number, d: number): void {
  g.box(0, y, z, w, h, d, { c: '#6b4526', m: M.WOOD });
  g.box(0, y + h, z, w + 0.08, 0.04, d + 0.08, { c: '#8c6238', m: M.WOOD });
  for (const s of [1, -1]) {
    for (let i = -1; i < 2; i++) {
      g.box(s * (w / 2 + 0.01), y + h + 0.04, z + i * d * 0.36, 0.05, 0.13, d * 0.2, {
        c: WHITE,
        team: 1,
        m: M.WOOD,
      });
      g.box(i * w * 0.36, y + h + 0.04, z + s * (d / 2 + 0.01), w * 0.2, 0.13, 0.05, {
        c: WHITE,
        team: 1,
        m: M.WOOD,
      });
    }
  }
}

/** The galley after its upgrades: with forts at both ends, and then with three masts and gold at the bow and stern. */
function warship(g: Geo, p: number, galleon: boolean): void {
  hull(g, 2.35, 0.86, galleon ? 0.44 : 0.38, {
    c: galleon ? '#4a2e1b' : '#553520',
    sheer: galleon ? 0.95 : 0.8,
  });
  const top = galleon ? 0.32 : 0.27;
  mast(g, 0.05, galleon ? 2.45 : 2.1, 0.05);
  sail(g, 0.8, 0.09, 1.15, 0.9);
  sail(g, 1.76, 0.09, 0.8, galleon ? 0.5 : 0.22, { full: 1 });
  castle(g, top, -0.86, 0.56, galleon ? 0.36 : 0.2, 0.44);
  castle(g, top, 0.72, 0.46, galleon ? 0.22 : 0.16, 0.36);
  oars(g, galleon ? 4 : 6, 0.42, 0.27, 0.27, 0.7);
  g.cone([0, 0.12, 1.1], [0, 0.08, 1.72], galleon ? 0.1 : 0.085, { c: BRONZE, m: M.METAL });
  for (const s of [1, -1]) {
    for (let i = 0; i < 6; i++) {
      g.at(
        s * 0.445,
        galleon ? 0.42 : 0.37,
        0.56 - i * 0.23,
        (k) => {
          k.cyl(0, 0, 0, 0.1, 0.1, 0.02, { team: 1, c: WHITE, s: 8 });
          k.cyl(0, 0.02, 0, 0.035, 0.02, 0.02, { c: galleon ? GOLD : BRONZE, m: M.METAL, s: 6 });
        },
        { rz: -s * 1.5 },
      );
    }
  }
  const crew: Vec[] = [
    [0.13, top + (galleon ? 0.26 : 0.2), 0.74],
    [-0.13, top + (galleon ? 0.26 : 0.2), 0.68],
    [0.15, top + (galleon ? 0.4 : 0.24), -0.82],
    [-0.15, top + (galleon ? 0.4 : 0.24), -0.9],
  ];
  for (const [x, y, z] of crew) {
    g.at(
      x,
      y,
      z,
      (k) =>
        human(k, {
          still: 1,
          weapon: 'bow',
          helm: galleon ? 'spike' : 'kettle',
          armour: galleon ? '#a9b0b7' : '#7b7f85',
          dress: 'mail',
        }),
      { s: p },
    );
  }
  if (galleon) {
    mast(g, 0.42, 1.75, 0.036);
    sail(g, 0.95, 0.45, 0.72, 0.6, { full: 1 });
    mast(g, -0.52, 1.95, 0.04);
    sail(g, 1.0, -0.49, 0.85, 0.7);
    g.cyl(0, 1.7, 0.02, 0.1, 0.13, 0.13, { c: '#6b4526', m: M.WOOD, s: 10 });
    g.flag(0, 2.52, 0.05, 0.6, 0.24);
    g.flag(0, 2.0, -0.52, 0.42, 0.18);
  } else {
    g.flag(0, 2.16, 0.05, 0.5, 0.2);
  }
  // the head of a beast at the bow, and its tail at the stern
  const gold = { c: GOLD, m: M.METAL };
  g.tube(
    [
      [0, 0.5, 1.08, 0.06, 0.075],
      [0, 0.86, 1.24, 0.05, 0.06],
      [0, 1.1, 1.4, 0.07, 0.07],
      [0, 1.09, 1.6, 0.045, 0.05],
      [0, 1.05, 1.74, 0.015, 0.02],
    ],
    gold,
  );
  for (const s of [1, -1]) {
    g.cone([s * 0.04, 1.14, 1.4], [s * 0.11, 1.34, 1.28], 0.024, gold);
  }
  g.tube(
    [
      [0, 0.55, -1.12, 0.05, 0.06],
      [0, 0.95, -1.28, 0.04, 0.05],
      [0, 1.22, -1.16, 0.028, 0.034],
      [0, 1.2, -1.0, 0.012, 0.014],
    ],
    gold,
  );
}

/** An edge of a plank: how far out, and at what share of the height. */
type Edge = [out: number, height: (h: number) => number];
