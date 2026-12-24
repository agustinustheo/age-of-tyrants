// Every unit, tree and projectile. Dinosaurs come from creatures.js, soldiers from people.js.
// +Z is forward, the ground is y = 0, 1 unit = 1 tile.
import { Geo, M, A, U, mix, shade, col, wearLivery } from './geo.js';
import {
  human,
  rider,
  skeleton,
  carrier,
  STEEL,
  BRONZE,
  GOLD,
  LEATHER,
  WOOD,
  BONE,
  WHITE,
} from './people.js';
import { spline } from './sculpt.js';
import {
  biped,
  trike,
  proto,
  stego,
  ankylo,
  brachio,
  croc,
  plesio,
  ptero,
  skull,
  horn,
  drape,
  band,
  sheet,
} from './creatures.js';

// ---------------------------------------------------------------- ships; y = 0 is the waterline
function hull(g, L, W, H, o = {}) {
  const n = 10;
  const c = o.c || '#6b4526';
  const st = [];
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
      const q = (a, b, cc, tm) => {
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

function sail(g, y, z, w, h, o = {}) {
  const B = [A.SAIL, 0, 0, 0];
  const n = 5;
  const m = 4;
  const P = (i, j) => {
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

const mast = (g, z, h, r = 0.035) =>
  g.rod([0, 0.1, z], [0, h, z], r, { r1: r * 0.6, c: '#54351b' });

const oars = (g, n, x, y, L, z0) => {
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

// ---------------------------------------------------------------- catalogue
// necks run from the shoulders to the skull joint: [y, z, half width, half depth]
export const NECK = {
  raptor: [
    [1.05, 0.5, 0.12, 0.165],
    [1.18, 0.68, 0.082, 0.108],
    [1.38, 0.76, 0.066, 0.082],
    [1.55, 0.82, 0.062, 0.07],
  ],
  bull: [
    [1.07, 0.48, 0.205, 0.275],
    [1.21, 0.72, 0.16, 0.21],
    [1.38, 0.89, 0.13, 0.16],
    [1.49, 0.99, 0.122, 0.135],
  ],
  allo: [
    [1.06, 0.5, 0.145, 0.2],
    [1.2, 0.7, 0.108, 0.145],
    [1.4, 0.82, 0.094, 0.115],
    [1.55, 0.9, 0.09, 0.098],
  ],
  ostrich: [
    [1.05, 0.5, 0.1, 0.14],
    [1.2, 0.66, 0.06, 0.078],
    [1.52, 0.72, 0.046, 0.052],
    [1.84, 0.79, 0.044, 0.046],
  ],
  ox: [
    [1.04, 0.5, 0.12, 0.16],
    [1.15, 0.66, 0.085, 0.11],
    [1.3, 0.76, 0.072, 0.086],
    [1.42, 0.82, 0.068, 0.075],
  ],
  long: [
    [1.07, 0.48, 0.145, 0.19],
    [1.22, 0.68, 0.098, 0.125],
    [1.5, 0.74, 0.076, 0.088],
    [1.8, 0.79, 0.066, 0.072],
    [1.98, 0.85, 0.062, 0.064],
  ],
  river: [
    [1.08, 0.5, 0.18, 0.24],
    [1.24, 0.74, 0.13, 0.17],
    [1.46, 0.88, 0.108, 0.13],
    [1.62, 0.98, 0.102, 0.11],
  ],
};

// How big each animal and ship is next to a person. A person is .84 tall everywhere, on foot, in a saddle or on a deck
// (1 m is about .48), so whoever is aboard is drawn at 1 / SIZE inside the model. Real sizes, a little tightened for the giants.
export const SIZE = {
  flanker: 0.94,
  jadeCrest: 1,
  duneRunner: 0.96,
  royalGuard: 1.2,
  frostclaw: 1.32,
  tyrantRider: 1.62,
  boneTyrant: 1.52,
  riverReaper: 1.55,
  breacher: 1.3,
  spinethrower: 1.25,
  powderback: 1.2,
  siegeWarden: 1.5,
  marshRanger: 1.25,
  tideRider: 1.4,
  proto: 0.54,
  dryo: 0.46,
  pachy: 0.62,
  wildRaptor: 0.58,
  raptorPet: 0.42,
  skyback: 1.42,
  skylancer: 1.45,
  skybomber: 1.25,
  stormQuetzal: 1.15,
  fishingShip: 1.6,
  transport: 1.85,
  galley: 1.65,
  fireShip: 1.65,
  cannonGalleon: 1.8,
};

const sized = (t, f) => (g) => g.at(0, 0, 0, (k) => f(k, 1 / SIZE[t]), { s: SIZE[t] });

// a two-legged mount with its rider; at: where along the back the saddle sits
const mounted = (t, at, look, man, more) =>
  sized(t, (k, p) => {
    const G = look.girth || 1;
    const wide = Math.min(1, Math.max(0, (0.19 * G * (look.barrel || 1) * SIZE[t] - 0.19) / 0.22));
    const r = biped(k, { ...look, tack: { ...look.tack, rs: p, lift: 0.05 * wide } });
    if (more) {
      more(k, r);
    }
    rider(k, 0, r.S.top(at) - (0.25 - 0.05 * wide) * p, at, p, { ...man, wide });
  });

export const REX = {
  base: '#8f8650',
  belly: '#dcc792',
  dark: '#262413',
  back: '#565230',
  limb: '#6a6340',
  pat: 'bands',
  freq: 11,
  amt: 0.8,
  girth: 1.46,
  leg: 1.66,
  arm: 0.5,
  fingers: 2,
  tail: 1.12,
  barrel: 1.05,
  head: 'rex',
  hs: 1.03,
  neck: NECK.bull,
  cell: 0.038,
  look: -0.03,
};

// saddle blanket and girth for flyers
const flyTack = (k, S) => {
  drape(k, S, {
    y: 0.03,
    z0: -0.2,
    z1: 0.2,
    off: 0.014,
    team: 1,
    trim: GOLD,
    arc: 1.5,
    nz: 4,
    n: 7,
  });
  band(k, S, [0, 0.02, 0.1], [0, 0, 1], 0.035, { off: 0.022, pin: {} });
  band(k, S, [0, 0.02, -0.12], [0, 0, 1], 0.035, { off: 0.022, pin: {} });
};

// spinosaur sail: skin stretched over tall spines, ragged along the top
const fin = (k, S) => {
  const n = 20;
  const G = [];
  const top = (t) => Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.93 + 0.07)), 0.75);
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const z = 0.1 - t * 1.22;
    const y = S.top(z) - 0.04;
    const h = top(t) * 0.92 * (i % 2 ? 0.955 : 1.02);
    G.push(
      Array.from({ length: 6 }, (_, j) => [0, y + (h * j) / 5, z - 0.1 * (j / 5) * (t + 0.3)]),
    );
  }
  const c = (i, j) => {
    const v = j / 5;
    return i % 2
      ? mix(mix('#3a3228', '#c06a2c', Math.min(1, v * 1.5)), '#e0a850', Math.max(0, v - 0.6) * 1.6)
      : mix('#24302b', '#6d3420', v);
  };
  for (const d of [0.007, -0.007]) {
    sheet(
      k,
      G.map((r) => r.map((p) => [d, p[1], p[2]])),
      () => ({ m: M.SCALE, bob: 0.06, cv: c }),
    );
  }
  for (let i = 0; i <= n; i += 2) {
    k.tube(
      G[i].map((p, j) => {
        const r = 0.022 * (1 - j / 7);
        return [p[0], p[1], p[2], r, r];
      }),
      { s: 5, m: M.SCALE, bob: 0.06, c: (t) => mix('#2c3a34', '#8a4a28', t) },
    );
  }
};

const UNIT = {
  villager: (g) => {
    human(g, { dress: 'work', helm: 'straw', legs: '#7a6248', weapon: 'none' });
    const R = [A.ARM, -0.155, 0.6, 0];
    const L = [A.ARMB, 0.155, 0.6, 0];
    const h = [-0.2, 0.42, 0.13];
    g.mark('gear');
    g.rod([h[0], h[1] - 0.1, h[2]], [h[0], h[1] + 0.3, h[2] + 0.1], 0.013, { c: WOOD, a: R, v: 1 });
    g.box(h[0], h[1] + 0.22, h[2] + 0.15, 0.02, 0.1, 0.14, { c: STEEL, m: M.METAL, a: R, v: 1 });
    g.rod([h[0], h[1] - 0.1, h[2]], [h[0], h[1] + 0.3, h[2] + 0.1], 0.013, { c: WOOD, a: R, v: 2 });
    g.tube(
      [
        [h[0], h[1] + 0.2, h[2] - 0.06, 0.004, 0.004],
        [h[0], h[1] + 0.3, h[2] + 0.1, 0.02, 0.02],
        [h[0], h[1] + 0.24, h[2] + 0.28, 0.004, 0.004],
      ],
      { c: STEEL, m: M.METAL, s: 4, a: R, v: 2 },
    );
    g.rod([h[0], h[1] - 0.05, h[2]], [h[0], h[1] + 0.22, h[2] + 0.06], 0.013, {
      c: WOOD,
      a: R,
      v: 3,
    });
    g.box(h[0], h[1] + 0.18, h[2] + 0.07, 0.06, 0.07, 0.13, {
      c: '#6d6f72',
      m: M.METAL,
      a: R,
      v: 3,
    });
    g.cyl(0.25, 0.25, 0.12, 0.07, 0.095, 0.11, { c: '#b98d4b', m: M.THATCH, a: L, v: 4 });
    g.ball(0.25, 0.36, 0.12, 0.08, 0.045, 0.08, { c: '#a8324a', a: L, v: 4, k: 4 });
    g.rod([h[0], h[1] - 0.25, h[2] - 0.04], [h[0], h[1] + 0.4, h[2] + 0.1], 0.012, {
      c: WOOD,
      a: R,
      v: 5,
    });
    g.cone([h[0], h[1] + 0.38, h[2] + 0.1], [h[0], h[1] + 0.52, h[2] + 0.13], 0.022, {
      c: STEEL,
      m: M.METAL,
      a: R,
      v: 5,
    });
    g.mark('');
  },
  // the same villager on the way home; render.js picks one by what is carried
  haulBerries: (g) => carrier(g, 'berries'),
  haulGrain: (g) => carrier(g, 'grain'),
  haulMeat: (g) => carrier(g, 'meat'),
  haulWood: (g) => carrier(g, 'wood'),
  haulGold: (g) => carrier(g, 'gold'),
  haulStone: (g) => carrier(g, 'stone'),
  militia: (g) =>
    human(g, { armour: '#7b7f85', helm: 'great', weapon: 'sword', shield: 'kite', cape: true }),
  spearman: (g) =>
    human(g, {
      helm: 'kettle',
      weapon: 'spear',
      len: 1.0,
      shield: 'round',
      legs: '#5c4c38',
      face: 'beard',
    }),
  archer: (g) =>
    human(g, { dress: 'jerkin', hood: '#5d7a48', helm: 'none', weapon: 'bow', legs: '#6b5638' }),
  skirmisher: (g) => {
    human(g, {
      dress: 'fur',
      helm: 'horn',
      weapon: 'javelin',
      shield: 'round',
      face: 'beard',
      legs: '#6b5a48',
    });
    g.mark('pack');
    for (let i = 0; i < 3; i++) {
      const x = -0.12 + i * 0.1;
      g.rod([-0.05 + i * 0.04, 0.36, -0.125], [x, 0.84, -0.17], 0.009, { cell: 'wood' });
      g.cone([x, 0.83, -0.169], [x * 1.12, 0.94, -0.18], 0.017, { c: '#cdd2d6', m: M.METAL });
    }
    g.tube(
      [
        [-0.03, 0.36, -0.12, 0.045, 0.03],
        [0, 0.56, -0.135, 0.062, 0.034],
      ],
      { cell: 'jerkin', s: 9 },
    );
  },
  shaman: (g) => {
    human(g, {
      dress: 'robe',
      tunic: '#e9dfc4',
      hood: '#e2d5b2',
      helm: 'none',
      weapon: 'staff',
      beard: '#e4e0d4',
      cape: true,
    });
    g.ball(0, 0.3, 0.2, 0.05, 0.06, 0.05, { c: '#f0a030', m: M.GLOW, v: 6, k: 4 });
  },
  skeleton,
  flanker: mounted(
    'flanker',
    -0.04,
    {
      base: '#d6cab0',
      belly: '#f6f0e0',
      dark: '#4d3a28',
      back: '#a08a68',
      limb: '#6e5b45',
      face: '#a83226',
      faceAt: 1.3,
      pat: 'bands',
      freq: 14,
      amt: 0.8,
      head: 'raptor',
      hs: 1.24,
      sickle: 1,
      arm: 1.15,
      neck: NECK.raptor,
      eye: '#ffb01c',
      tack: {},
    },
    { weapon: 'sabre', helm: 'horn', cape: true, tunic: '#d6c8a4', beard: '#2a1c12' },
  ),
  duneRunner: mounted(
    'duneRunner',
    -0.04,
    {
      base: '#c08a48',
      belly: '#f0dcae',
      dark: '#6e4522',
      limb: '#8a6238',
      pat: 'saddle',
      amt: 0.75,
      head: 'ostrich',
      hs: 1.15,
      girth: 0.9,
      leg: 0.84,
      arm: 0.85,
      neck: NECK.ostrich,
      tack: {},
    },
    { weapon: 'bow', tunic: '#e4d8ba', hood: '#e9dfc6', helm: 'none', cape: true },
  ),
  royalGuard: mounted(
    'royalGuard',
    -0.04,
    {
      base: '#6d8a45',
      belly: '#dccf92',
      dark: '#1d2f1b',
      back: '#3d5a30',
      limb: '#55693c',
      pat: 'bands',
      freq: 11,
      amt: 0.75,
      mottle: 0.8,
      head: 'allo',
      brow: '#8a3324',
      hs: 1.12,
      girth: 1.14,
      leg: 1.2,
      arm: 1.05,
      claws: 0.09,
      neck: NECK.allo,
      tack: { collar: '#c39a45', drop: 0.3, len: 0.3 },
    },
    {
      armour: '#c39a45',
      helm: 'great',
      helmC: '#cfa84c',
      weapon: 'lance',
      len: 1.25,
      pennant: 1,
      cape: true,
    },
  ),
  breacher: sized('breacher', trike),
  spinethrower: sized('spinethrower', stego),
  powderback: sized('powderback', ankylo),
  siegeWarden: sized('siegeWarden', brachio),
  marshRanger: sized('marshRanger', croc),
  tideRider: sized('tideRider', plesio),
  tyrantRider: mounted(
    'tyrantRider',
    -0.06,
    { ...REX, tack: { len: 0.25, drop: 0.16, trim: STEEL, rs: 0.7 } },
    { armour: '#8b9096', helm: 'great', weapon: 'lance', len: 1.5, pennant: 1, cape: true },
    (k, r) => {
      const t = r.S.top(-0.24);
      k.rod([0.1, t - 0.05, -0.46], [0.12, t + 1.3, -0.54], 0.014, { c: WOOD, bob: 0.07 });
      k.flag(0.12, t + 1.28, -0.54, 0.6, 0.28);
    },
  ),
  boneTyrant: sized('boneTyrant', bones),
  frostclaw: mounted(
    'frostclaw',
    -0.06,
    {
      base: '#ccd3d4',
      belly: '#f6f6f0',
      dark: '#4e6170',
      back: '#8ea0ac',
      limb: '#5d5a58',
      face: '#8f3a30',
      faceAt: 0.99,
      pat: 'bands',
      freq: 11,
      amt: 0.75,
      head: 'ostrich',
      beak: '#2f2a28',
      hs: 1.55,
      girth: 1.16,
      barrel: 1.06,
      leg: 1.2,
      arm: 1.5,
      claws: 0.24,
      clawC: '#8a7a62',
      tail: 0.84,
      neck: NECK.long,
      tack: { c: '#7a6246', m: M.FUR, trim: '#d8cdb4', trimM: M.FUR },
    },
    { weapon: 'halberd', helm: 'horn', beard: '#d9d2c0', cape: true, tunic: '#5a4a38' },
  ),
  riverReaper: mounted(
    'riverReaper',
    0.24,
    {
      base: '#5c7468',
      belly: '#d6cca0',
      dark: '#15211d',
      back: '#31463f',
      limb: '#465950',
      pat: 'bands',
      freq: 9,
      amt: 0.7,
      mottle: 0.9,
      head: 'spino',
      hs: 1.3,
      girth: 1.28,
      leg: 1.34,
      arm: 1.2,
      claws: 0.13,
      neck: NECK.river,
      cell: 0.037,
      look: 0.05,
      eye: '#ff8a20',
      tack: { len: 0.2, z: 0.24, rs: 0.82 },
    },
    { armour: '#76828a', helm: 'great', weapon: 'lance', len: 1.3, pennant: 1 },
    (k, r) => {
      fin(k, r.S);
    },
  ),
  jadeCrest: mounted(
    'jadeCrest',
    -0.04,
    {
      base: '#558a6c',
      belly: '#ded7a8',
      dark: '#16302a',
      back: '#2f5a49',
      limb: '#4a6050',
      face: '#b9c4b4',
      faceAt: 1.3,
      pat: 'bands',
      freq: 12,
      amt: 0.8,
      head: 'raptor',
      hs: 1.24,
      sickle: 1,
      arm: 1.15,
      neck: NECK.raptor,
      eye: '#f0a020',
      crest: '#b5442e',
      tack: { collar: '#b5442e', trim: '#d3a13a' },
    },
    { armour: '#2f4a42', helm: 'kabuto', helmC: '#33443e', weapon: 'sabre', cape: false },
  ),
  shadeAgent: (g) => {
    g.at(-0.12, 0, 0, (k) =>
      human(k, {
        tunic: '#23242a',
        hood: '#1d1e24',
        helm: 'none',
        weapon: 'bow',
        legs: '#1c1a1c',
        cape: '#26272e',
      }),
    );
    g.at(-0.12, 0, 0, (k) =>
      k.mark('trunk').box(0, 0.5, 0.1, 0.2, 0.06, 0.02, { team: 1, c: WHITE, m: M.CLOTH }),
    );
    g.mark('').at(
      0.36,
      0,
      0.02,
      (k) =>
        biped(k, {
          base: '#46543f',
          belly: '#a3a27a',
          dark: '#1b231c',
          limb: '#39422f',
          pat: 'bands',
          freq: 12,
          amt: 0.8,
          head: 'raptor',
          hs: 1.12,
          sickle: 1,
          girth: 0.94,
          neck: NECK.raptor,
          eye: '#ffb020',
        }),
      { s: SIZE.raptorPet },
    );
  },
  skyback: sized('skyback', (g, p) => {
    ptero(g, {
      base: '#7a5634',
      wing: '#c9803a',
      tip: '#7a2a1c',
      crest: 1,
      span: 1.05,
      dress: flyTack,
    });
    g.at(
      0,
      -0.01,
      -0.02,
      (k) => human(k, { seated: 1, weapon: 'spear', len: 0.8, helm: 'horn', cape: true }),
      { s: p, rx: 0.25 },
    );
  }),
  skylancer: sized('skylancer', (g, p) => {
    ptero(g, {
      base: '#5c6066',
      belly: '#c4c0b0',
      wing: '#8a8672',
      tip: '#2f3a48',
      crest: 0.9,
      crestC: '#d3a13a',
      s: 1.12,
      span: 1.08,
      dress: flyTack,
    });
    g.at(
      0,
      0.015,
      -0.04,
      (k) =>
        human(k, {
          seated: 1,
          armour: '#8f959b',
          weapon: 'lance',
          len: 1.35,
          helm: 'great',
          cape: true,
          pennant: 1,
        }),
      { s: p, rx: 0.4 },
    );
  }),
  skybomber: sized('skybomber', (g, p) => {
    ptero(g, {
      base: '#6a5240',
      belly: '#d6c19a',
      wing: '#a8824f',
      tip: '#3f2c20',
      neck: 0.5,
      beak: 0.72,
      crest: 0.6,
      crestC: '#8a5a30',
      s: 1.5,
      span: 1.12,
      fur: 1,
      dress: flyTack,
    });
    g.at(
      0,
      0.07,
      0.0,
      (k) =>
        human(k, {
          still: 1,
          seated: 1,
          tunic: '#7a4526',
          helm: 'cap',
          goggles: 1,
          beard: '#8c857a',
          weapon: 'none',
        }),
      { s: p },
    );
    for (const [x, z] of [
      [0.22, -0.2],
      [-0.22, -0.2],
      [0.22, 0.05],
      [-0.22, 0.05],
    ]) {
      g.cyl(x, -0.22, z, 0.08, 0.08, 0.2, { c: '#55331a', m: M.WOOD, s: 7 });
    }
  }),
  stormQuetzal: sized('stormQuetzal', (g, p) => {
    ptero(g, {
      base: '#cfc4ae',
      belly: '#f0e6cc',
      dark: '#6d5a44',
      headC: '#b06a34',
      wing: '#c79a58',
      tip: '#3a2a22',
      neck: 0.72,
      beak: 0.95,
      crest: 0.45,
      s: 1.95,
      span: 1.12,
      fur: 1,
      dress: flyTack,
    });
    g.at(
      0,
      0.1,
      0.0,
      (k) =>
        human(k, {
          still: 1,
          seated: 1,
          armour: '#9a6a34',
          helm: 'cap',
          goggles: 1,
          beard: '#e6e0d2',
          weapon: 'none',
          cape: true,
        }),
      { s: p },
    );
    for (const s of [1, -1]) {
      for (const z of [-0.45, -0.2, 0.05]) {
        g.ball(s * 0.33, -0.22, z, 0.12, 0.12, 0.12, { c: '#232326', m: M.METAL, s: 7, k: 5 });
        g.rod([s * 0.33, -0.1, z], [s * 0.36, 0.02, z], 0.01, { c: '#ffb040', m: M.GLOW });
      }
    }
    g.rod([0, 0.3, -0.5], [0, 1.0, -0.7], 0.014, { c: WOOD });
    g.flag(0, 0.98, -0.7, 0.6, 0.26);
  }),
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
  proto: sized('proto', proto),
  dryo: sized('dryo', (k) => {
    biped(k, {
      base: '#7d7a42',
      belly: '#ddd0a0',
      dark: '#3d3f1e',
      limb: '#6a6234',
      pat: 'bands',
      freq: 15,
      amt: 0.75,
      head: 'dryo',
      hs: 0.98,
      girth: 0.86,
      leg: 0.86,
      arm: 0.85,
      neck: NECK.ox,
      eye: '#d98a1c',
      look: 0.1,
    });
  }),
  pachy: sized('pachy', (k) => {
    biped(k, {
      base: '#77543c',
      belly: '#d3b58a',
      dark: '#a03d22',
      limb: '#5e4632',
      pat: 'spots',
      freq: 6.5,
      amt: 0.8,
      head: 'pachy',
      dome: '#d9a763',
      hs: 1.3,
      girth: 1.08,
      leg: 1.1,
      arm: 0.8,
      neck: NECK.ox,
      look: 0.32,
    });
  }),
  wildRaptor: sized('wildRaptor', (k) => {
    biped(k, {
      base: '#8a5030',
      belly: '#d8b98a',
      dark: '#2a1a14',
      limb: '#54402e',
      pat: 'bands',
      freq: 13,
      amt: 0.85,
      head: 'raptor',
      hs: 1.12,
      sickle: 1,
      arm: 1.1,
      neck: NECK.raptor,
    });
  }),
};

function bones(g, man) {
  const B = '#d6ccab';
  const bob = 0.06;
  const N = [A.NECK, 0, 1.16, 0.5];
  const v = (pts, n, r, a, w) => {
    const P = spline(pts, n);
    P.forEach((p, i) => {
      const t = i / (P.length - 1);
      const q = { c: B, bob, s: 6, k: 4, ...(a ? { a: [...a.slice(0, 4), w ? w(t) : t] } : {}) };
      g.ball(p[0], p[1], p[2], p[3] * r, p[3] * r, p[3] * r * 1.15, q);
      g.cone(
        [p[0], p[1] + p[3] * 0.7, p[2]],
        [p[0], p[1] + p[3] * 2.3, p[2] - p[3] * 0.8],
        p[3] * 0.4,
        { c: shade(B, 0.85), bob, ...(q.a ? { a: q.a } : {}) },
      );
    });
  };
  v(
    [
      [0, 1.24, -0.4, 0.085],
      [0, 1.3, 0, 0.09],
      [0, 1.26, 0.5, 0.085],
    ],
    5,
    1,
  );
  v(
    [
      [0, 1.22, -0.45, 0.08],
      [0, 1.1, -1.1, 0.05],
      [0, 1.2, -2.0, 0.012],
    ],
    6,
    1,
    [A.TAIL, 0, 1.2, -0.4],
  );
  v(
    [
      [0, 1.26, 0.55, 0.08],
      [0, 1.5, 0.8, 0.08],
      [0, 1.68, 0.9, 0.075],
    ],
    3,
    1,
    N,
    (t) => 0.3 + 0.7 * t,
  );
  for (let i = 0; i < 7; i++) {
    for (const s of [1, -1]) {
      const z = -0.22 + i * 0.115;
      const d = 0.3 + Math.sin((i / 6) * Math.PI) * 0.12;
      g.tube(
        spline(
          [
            [0, 1.27, z, 0.02, 0.024],
            [s * d * 0.62, 1.24, z - 0.03, 0.022, 0.026],
            [s * d * 0.98, 1.02, z - 0.01, 0.02, 0.024],
            [s * d * 0.74, 0.8, z + 0.05, 0.017, 0.02],
            [s * 0.05, 0.73, z + 0.1, 0.011, 0.012],
          ],
          4,
        ),
        { c: (t) => mix(B, shade(B, 0.7), t), s: 6, bob },
      );
    }
  }
  for (const [s, L, K] of [
    [1, A.LEGL, A.SHINL],
    [-1, A.LEGR, A.SHINR],
  ]) {
    const hip = [L, s * 0.2, 1.12, -0.18];
    const sh = { a: [K, s * 0.26, 0.62, 0.14], b: hip, c: B, m: M.PLAIN };
    g.ball(s * 0.14, 1.12, -0.2, 0.1, 0.16, 0.2, { c: shade(B, 0.9), bob, k: 5 });
    g.tube(
      spline(
        [
          [s * 0.2, 1.14, -0.2, 0.085, 0.08],
          [s * 0.22, 1.02, -0.11, 0.052, 0.055],
          [s * 0.24, 0.82, 0.02, 0.046, 0.05],
          [s * 0.26, 0.68, 0.11, 0.062, 0.066],
          [s * 0.26, 0.61, 0.15, 0.078, 0.08],
        ],
        3,
      ),
      { c: B, s: 9, a: hip },
    );
    g.tube(
      spline(
        [
          [s * 0.26, 0.64, 0.15, 0.066, 0.07],
          [s * 0.26, 0.55, 0.09, 0.046, 0.05],
          [s * 0.26, 0.4, -0.02, 0.034, 0.038],
          [s * 0.26, 0.27, -0.12, 0.054, 0.056],
          [s * 0.26, 0.18, -0.09, 0.036, 0.038],
          [s * 0.26, 0.05, 0.0, 0.046, 0.042],
        ],
        3,
      ),
      { s: 8, ...sh },
    );
    for (const d of [-0.5, 0, 0.5]) {
      g.cone([s * 0.26 + d * 0.06, 0.05, 0], [s * 0.26 + d * 0.26, 0.015, 0.26], 0.04, sh);
    }
    g.rod([s * 0.18, 1.06, 0.5], [s * 0.2, 0.9, 0.6], 0.02, { c: B, bob });
  }
  g.at(0, 1.66, 0.92, (k) => skull(k, [A.NECK, 0, -0.5, -0.42], B), { s: 1.02 });
  g.ball(0, 1.02, 0.15, 0.16, 0.17, 0.28, { c: '#58d84a', m: M.GLOW, bob, k: 5 });
  for (const s of [1, -1]) {
    g.two(
      [
        [s * 0.3, 1.24, -0.2],
        [s * 0.3, 1.24, 0.2],
        [s * 0.38, 0.78, 0.2],
        [s * 0.4, 0.6, -0.02],
        [s * 0.38, 0.74, -0.18],
      ],
      { c: WHITE, team: 1, m: M.CLOTH, bob },
    );
  }
  g.box(0, 1.4, 0, 0.26, 0.05, 0.34, { c: '#2a2030', bob });
  g.at(
    0,
    1.22,
    0,
    (k) =>
      human(k, {
        seated: 1,
        tunic: '#1c1722',
        hood: '#19141f',
        helm: 'none',
        weapon: 'staff',
        cape: '#221a2a',
        wide: 0.6,
      }),
    { s: man, bob },
  );
}

// ---------------------------------------------------------------- nature
const leaf = (g, x, y, z, r, c, seed, sq = 0.8) =>
  g.ball(x, y, z, r, r * sq, r, {
    c: (p) =>
      mix(shade(c, 0.55), shade(c, 1.25), Math.max(0, Math.min(1, (p[1] / (r * sq) + 1) / 2))),
    m: M.LEAF,
    lump: 0.13,
    seed,
    s: 7,
    k: 5,
    a: [A.WIND, 0, 0, 0],
  });

const NATURE = {
  oak: (g, v) => {
    const h = 0.8 + v * 0.12;
    const c = ['#6d8a34', '#86953a', '#55752f'][v % 3];
    g.tube(
      [
        [0, -0.1, 0, 0.13, 0.13],
        [0.03, h * 0.6, 0, 0.08, 0.08],
        [0.05, h + 0.2, 0.02, 0.05, 0.05],
      ],
      { c: '#4e3824', m: M.WOOD, s: 6 },
    );
    leaf(g, 0, h + 0.55, 0, 0.58, c, v);
    leaf(g, 0.36, h + 0.3, 0.12, 0.38, shade(c, 0.9), v + 2);
    leaf(g, -0.32, h + 0.28, -0.16, 0.4, shade(c, 0.95), v + 4);
    leaf(g, 0.02, h + 0.95, -0.05, 0.38, shade(c, 1.1), v + 6);
  },
  redwood: (g, v) => {
    const h = 2.3 + v * 0.35;
    const c = ['#3f6236', '#4a6b34', '#38593a'][v % 3];
    g.tube(
      [
        [0, -0.1, 0, 0.18, 0.18],
        [0, 0.4, 0, 0.11, 0.11],
        [0, h, 0, 0.03, 0.03],
      ],
      { c: '#6a4028', m: M.WOOD, s: 7 },
    );
    for (let i = 0; i < 5; i++) {
      g.cyl(0, 0.75 + i * h * 0.17, 0, 0.62 - i * 0.1, 0.1, 0.62, {
        c: (p) => (p[1] < 0.1 ? shade(c, 0.6) : shade(c, 1.15)),
        m: M.LEAF,
        s: 8,
        off: i,
      });
    }
  },
  fern: (g, v) => {
    const h = 1.1 + v * 0.3;
    const c = '#6f9637';
    g.tube(
      [
        [0, -0.1, 0, 0.1, 0.1],
        [0.06, h * 0.5, 0, 0.075, 0.075],
        [0, h, 0.04, 0.085, 0.085],
      ],
      { c: '#5b4630', m: M.THATCH, s: 6 },
    );
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * 6.28 + v;
      const s = Math.sin(a);
      const q = Math.cos(a);
      const P = (r, y, w) => [
        [s * r + q * w, y, q * r - s * w + 0.04],
        [s * r - q * w, y, q * r + s * w + 0.04],
      ];
      const [p0, p1] = P(0.05, h, 0.03);
      const [q0, q1] = P(0.45, h + 0.22, 0.13);
      const [r0, r1] = P(0.85, h - 0.02, 0.07);
      const [e0] = P(1.05, h - 0.3, 0);
      g.two([p0, p1, q1, q0], { c: shade(c, 0.75), m: M.LEAF });
      g.two([q0, q1, r1, r0], { c, m: M.LEAF });
      g.two([r0, r1, e0], { c: shade(c, 1.2), m: M.LEAF });
    }
  },
  palm: (g, v) => {
    const h = 1.9 + v * 0.35;
    const c = '#6a8c3a';
    const bx = 0.22;
    g.tube(
      [
        [0, -0.1, 0, 0.11, 0.11],
        [0.08, h * 0.5, 0, 0.07, 0.07],
        [bx, h, 0, 0.06, 0.06],
      ],
      { c: '#7a5c3a', m: M.THATCH, s: 6 },
    );
    for (let i = 0; i < 9; i++) {
      const a = (i / 9) * 6.28 + v;
      const s = Math.sin(a);
      const q = Math.cos(a);
      const P = (r, y, w) => [
        [bx + s * r + q * w, y, q * r - s * w],
        [bx + s * r - q * w, y, q * r + s * w],
      ];
      const [p0, p1] = P(0.03, h, 0.03);
      const [q0, q1] = P(0.4, h + 0.14, 0.12);
      const [r0, r1] = P(0.75, h - 0.1, 0.08);
      const [e0] = P(0.95, h - 0.45, 0);
      g.two([p0, p1, q1, q0], { c: shade(c, 0.7), m: M.LEAF });
      g.two([q0, q1, r1, r0], { c, m: M.LEAF });
      g.two([r0, r1, e0], { c: shade(c, 1.2), m: M.LEAF });
    }
    for (let i = 0; i < 3; i++) {
      g.ball(bx + Math.sin(i * 2) * 0.09, h - 0.07, Math.cos(i * 2) * 0.09, 0.05, 0.06, 0.05, {
        c: '#8a4a22',
        s: 5,
        k: 4,
      });
    }
  },
  pine: (g, v) => {
    const h = 1.8 + v * 0.35;
    const c = '#37554a';
    g.tube(
      [
        [0, -0.1, 0, 0.11, 0.11],
        [0, h, 0, 0.02, 0.02],
      ],
      { c: '#4a3526', m: M.WOOD, s: 6 },
    );
    for (let i = 0; i < 4; i++) {
      const y = 0.4 + i * h * 0.2;
      const r = 0.62 - i * 0.13;
      g.cyl(0, y, 0, r, 0.06, 0.66, {
        c: (p) => (p[1] < 0.1 ? shade(c, 0.6) : c),
        m: M.LEAF,
        s: 8,
        off: i * 0.6,
      });
      g.cyl(0, y + 0.17, 0, r * 0.78, 0.05, 0.52, { c: '#eef3f6', s: 8, off: i * 0.6 });
    }
  },
  bush: (g, v) => {
    leaf(g, 0, 0.22, 0, 0.34, '#4f6f30', v, 0.75);
    leaf(g, 0.2, 0.17, 0.12, 0.24, '#587a34', v + 3, 0.75);
    for (let i = 0; i < 12; i++) {
      const a = i * 2.4;
      const r = 0.26 + (i % 3) * 0.05;
      g.ball(Math.sin(a) * r, 0.2 + (i % 4) * 0.08, Math.cos(a) * r, 0.045, 0.045, 0.045, {
        c: i % 3 ? '#b3203c' : '#d8455a',
        s: 5,
        k: 4,
      });
    }
  },
  gold: (g, v) => {
    const R = (i) => {
      const x = Math.sin(i * 91.7 + v * 13) * 43758.5;
      return x - Math.floor(x);
    };
    for (let i = 0; i < 6; i++) {
      g.ball(
        (R(i) - 0.5) * 0.6,
        0.1 + R(i + 9) * 0.1,
        (R(i + 3) - 0.5) * 0.6,
        0.16 + R(i + 5) * 0.12,
        0.18 + R(i + 6) * 0.16,
        0.16 + R(i + 7) * 0.1,
        {
          c: i % 3 === 0 ? '#6e6555' : '#d9a429',
          m: i % 3 ? M.METAL : M.STONE,
          lump: 0.25,
          seed: i,
          s: 5,
          k: 4,
        },
      );
    }
  },
  stone: (g, v) => {
    const R = (i) => {
      const x = Math.sin(i * 71.3 + v * 19) * 43758.5;
      return x - Math.floor(x);
    };
    for (let i = 0; i < 5; i++) {
      g.ball(
        (R(i) - 0.5) * 0.55,
        0.1 + R(i + 9) * 0.1,
        (R(i + 3) - 0.5) * 0.55,
        0.18 + R(i + 5) * 0.14,
        0.2 + R(i + 6) * 0.18,
        0.18 + R(i + 7) * 0.12,
        { c: i % 2 ? '#8b8a86' : '#a3a099', lump: 0.28, seed: i, s: 5, k: 4 },
      );
    }
  },
  rock: (g, v) => {
    for (let i = 0; i < 3; i++) {
      g.ball(
        Math.sin(i * 2.3 + v) * 0.2,
        0.06,
        Math.cos(i * 2.3 + v) * 0.2,
        0.16 + (i % 2) * 0.1,
        0.13 + (i % 2) * 0.1,
        0.15,
        { c: '#7d766a', lump: 0.28, seed: i + v, s: 6, k: 4 },
      );
    }
  },
  fish: (g) => {
    for (let i = 0; i < 4; i++) {
      const a = i * 1.57;
      g.at(
        Math.sin(a) * 0.28,
        -0.03,
        Math.cos(a) * 0.28,
        (k) => {
          k.tube(
            [
              [0, 0, -0.16, 0.008, 0.03],
              [0, 0.01, 0, 0.03, 0.05],
              [0, 0, 0.14, 0.008, 0.012],
            ],
            { c: '#9fb8c2', m: M.METAL, s: 5 },
          );
          k.two(
            [
              [0, 0, -0.14],
              [0, 0.06, -0.24],
              [0, -0.05, -0.24],
            ],
            { c: '#7f9ba8' },
          );
        },
        { ry: a + 1.57, a: [A.BOB, 0, 0, 0, 1] },
      );
    }
  },
  relic: (g) => {
    g.ball(0, 0.3, 0, 0.2, 0.26, 0.2, {
      c: '#f0a02c',
      m: M.GLOW,
      s: 8,
      k: 6,
      a: [A.BOB, 0, 0, 0, 1],
    });
    g.tube(
      [
        [-0.05, 0.24, 0.05, 0.02, 0.02],
        [0, 0.32, 0.1, 0.04, 0.04],
        [0.04, 0.3, 0, 0.02, 0.02],
      ],
      { c: '#3a1c08', s: 5 },
    );
    g.cyl(0, 0, 0, 0.22, 0.16, 0.1, { c: '#6b655b', m: M.STONE, s: 7 });
  },
  stump: (g) => {
    g.cyl(0, -0.05, 0, 0.13, 0.1, 0.17, { c: '#5b4128', m: M.WOOD, s: 7 });
  },
  tuft: (g, v) => {
    for (let i = 0; i < 6; i++) {
      const a = i * 1.05 + v;
      const h = 0.16 + (i % 3) * 0.06;
      const x = Math.sin(a) * 0.09;
      const z = Math.cos(a) * 0.09;
      const q = 0.018;
      g.two(
        [
          [x - q, 0, z],
          [x + q, 0, z],
          [x + Math.sin(a) * 0.07, h, z + Math.cos(a) * 0.07],
        ],
        {
          c: ['#fff', '#fff', '#fff'].map((k, j) => shade('#ffffff', j === 2 ? 1 : 0.55)),
          team: 1,
          a: [A.FLAG, 0, 0, 0],
          w: [0, 0, 0.3],
        },
      );
    }
  },
};

const SHOT = {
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
};

const cache = {};
const make = (k, f) =>
  (cache[k] ||= (() => {
    const g = new Geo();
    f(g);
    return g.build();
  })());

// Sculpting and painting a dinosaur takes a few tenths of a second, so workers prepare them ahead of
// time. Anything asked for before it is ready, or where workers are not allowed, is made on the spot.
export const BEASTS = [
  'proto',
  'dryo',
  'pachy',
  'wildRaptor',
  'flanker',
  'marshRanger',
  'duneRunner',
  'skyback',
  'tideRider',
  'breacher',
  'royalGuard',
  'spinethrower',
  'powderback',
  'skylancer',
  'shadeAgent',
  'jadeCrest',
  'frostclaw',
  'riverReaper',
  'tyrantRider',
  'siegeWarden',
  'skybomber',
  'stormQuetzal',
  'boneTyrant',
];

export function warm(n = 2) {
  const q = ['@people', ...BEASTS];
  for (let i = 0; i < n; i++) {
    let w;
    const next = () => {
      let t;
      while ((t = q.shift()) && (cache['u' + t] || (t === '@people' && U.uPpl.value))) {}
      if (t) {
        w.postMessage(t);
      } else {
        w.terminate();
      }
    };
    try {
      w = new Worker(new URL('./sculptor.js', import.meta.url), { type: 'module' });
      w.onerror = (e) => {
        e.preventDefault();
        w.terminate();
      };
      w.onmessage = ({ data: d }) => {
        if (d.livery) {
          wearLivery(d.livery);
        } else {
          cache['u' + d.type] ||= Geo.from(d);
        }
        next();
      };
      next();
    } catch {
      return;
    }
  }
}

export const unitGeo = (t) => make('u' + t, UNIT[t]);
export const natureGeo = (t, v = 0) => make('n' + t + v, (g) => NATURE[t](g, v));
export const shotGeo = (t) => make('s' + t, SHOT[t]);
export const UNIT_MODELS = Object.keys(UNIT);
export const SHOTS = Object.keys(SHOT);
export const NATURES = Object.keys(NATURE);
