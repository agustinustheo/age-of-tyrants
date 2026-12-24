// Soldiers, villagers and riders: simple bodies dressed in the painted sheet from livery.js. Faces, folds,
// mail, plate and heraldry are paint; only the outline is modelled. +Z is forward, the ground is y = 0, 1 unit = 1 tile.
import { M, A, shade, col } from './geo.js';

export const SKIN = '#c98f66';
export const STEEL = '#8f959b';
export const DARK = '#2b2a2c';
export const BRONZE = '#a8762f';
export const GOLD = '#d3a13a';
export const LEATHER = '#5a3a22';
export const WOOD = '#6b4526';
export const BONE = '#d9cfae';
export const WHITE = '#fff';
const TAU = 6.2832;
const sin = Math.sin;
const cos = Math.cos;
const BLADE = '#cdd2d6';
const TEAM = { c: WHITE, team: 1 };
const mid = (a, b, t) => a + (b - a) * t;
const along = (L, t) => {
  t = Math.min(1, Math.max(0, t)) * (L.length - 1);
  const i = Math.min(L.length - 2, t | 0);
  return mid(L[i], L[i + 1], t - i);
};
const around = (u, r, rz = r) => [sin(u * TAU) * r, -cos(u * TAU) * rz]; // u = .5 is the front

// skirts, coats and robes: a flared tube of cloth that ripples towards the hem
export function skirt(g, y0, y1, r0, r1, o = {}) {
  g.mark('skirt');
  const n = o.folds || 7;
  const step = o.step ?? 1;
  const dz = o.dz || 0;
  const nu = (o.nu || 20) / 2;
  // each half follows its own leg, so a stride lifts the cloth and never pokes through it
  for (const h of [0, 0.5]) {
    const leg = o.still
      ? {}
      : {
          a: [h ? A.LEGR : A.LEGL, h ? -0.07 : 0.07, 0.38, 0],
          W: (u, v) =>
            Math.min(1, Math.abs(sin((h + u / 2) * TAU)) * 1.7) *
            Math.min(1, (1 - v) * 1.25) *
            0.95 *
            step,
        };
    g.grid(
      nu,
      4,
      (t, v) => {
        const u = h + t / 2;
        const w = 1 - v;
        const r = mid(r0, r1, Math.pow(v, 1.3)) + sin(u * TAU * n + 1) * 0.011 * w;
        const [x, z] = around(u, r, r * 0.86);
        return [x, mid(y0, y1, v) + sin(u * TAU * n + 2) * 0.006 * w, z + dz * w];
      },
      { flip: 1, cell: 'skirt', ...o, ...leg, at: (t, v) => [h + t / 2, v] },
    );
  }
  return g;
}

// cloak from the shoulders: hangs clear of the back on foot, spreads over the saddle on a rider
export function cloak(g, o = {}) {
  const L = o.len || 0.44;
  const sat = o.seated;
  g.mark('cape').grid(
    8,
    6,
    (u, v) => {
      const d = 1 - v;
      const x = u * 2 - 1;
      const w = mid(0.125, sat ? 0.2 : 0.19, d);
      const y = sat ? 0.155 * sin(Math.min(1, d * 1.7) * 1.5708) + 0.05 * d : d * L;
      const z = sat ? 0.05 * d + 0.33 * Math.pow(d, 1.7) : Math.pow(d, 0.8) * 0.13;
      return [
        -x * w,
        0.632 - y - (1 - x * x) * 0.01 * v,
        -0.088 - z + x * x * 0.075 * (1 - d * 0.4) + sin(u * 15 + 1) * 0.014 * d,
      ];
    },
    {
      cell: 'cloth',
      back: { c: shade(o.c || '#d8d8d8', 0.7) },
      a: [A.CAPE, 0, 0.62, -0.09],
      W: (u, v) => Math.pow(1 - v, 0.8) * (sat ? 0.3 : 1),
      ...o,
    },
  );
  for (const s of [1, -1]) {
    g.ball(s * 0.1, 0.628, 0.045, 0.019, 0.019, 0.012, { c: GOLD, m: M.METAL, s: 6, k: 4 });
  }
}

// head and neck; the face is painted on
export function head(g, cell = 'face') {
  g.tube(
    [
      [0, 0.635, 0, 0.043, 0.042],
      [0, 0.668, 0.004, 0.039, 0.042],
      [0, 0.684, 0.015, 0.05, 0.056],
      [0, 0.708, 0.015, 0.064, 0.072],
      [0, 0.742, 0.01, 0.071, 0.08],
      [0, 0.776, 0.004, 0.073, 0.082],
      [0, 0.806, 0, 0.064, 0.072],
      [0, 0.828, -0.003, 0.043, 0.048],
      [0, 0.838, -0.004, 0.012, 0.014],
    ],
    { cell, vy: [0.635, 0.84], s: 14 },
  );
  if (cell !== 'skull') {
    g.ball(0, 0.727, 0.089, 0.011, 0.017, 0.013, { cell: 'bare', vr: [0.48, 0.6], s: 6, k: 4 });
  }
}

function helmet(g, o) {
  const c = o.helmC || STEEL;
  const P = { c, m: M.PAINTM, s: 14 };
  switch (o.helm) {
    case 'great':
      g.tube(
        [
          [0, 0.652, 0.008, 0.079, 0.086],
          [0, 0.7, 0.008, 0.086, 0.096],
          [0, 0.765, 0.006, 0.089, 0.099],
          [0, 0.808, 0.004, 0.085, 0.094],
          [0, 0.832, 0.002, 0.06, 0.067],
          [0, 0.842, 0, 0.014, 0.014],
        ],
        { ...P, cell: 'greatHelm', vy: [0.652, 0.845], s: 16 },
      );
      break;
    case 'kettle':
      g.tube(
        [
          [0, 0.765, 0, 0.148, 0.152],
          [0, 0.776, 0, 0.142, 0.146],
          [0, 0.79, 0, 0.094, 0.1],
          [0, 0.822, 0, 0.084, 0.09],
          [0, 0.855, 0, 0.058, 0.062],
          [0, 0.872, 0, 0.012, 0.012],
        ],
        { ...P, cell: 'dome' },
      );
      break;
    case 'horn':
      g.tube(
        [
          [0, 0.77, 0, 0.079, 0.089],
          [0, 0.79, 0, 0.08, 0.09],
          [0, 0.824, 0, 0.07, 0.078],
          [0, 0.852, 0, 0.045, 0.05],
          [0, 0.866, 0, 0.01, 0.01],
        ],
        { ...P, cell: 'dome' },
      );
      g.box(0, 0.722, 0.092, 0.018, 0.06, 0.01, { c, m: M.METAL, t: 1.2 });
      for (const s of [1, -1]) {
        g.tube(
          [
            [s * 0.072, 0.81, 0, 0.021, 0.021],
            [s * 0.115, 0.825, 0.004, 0.018, 0.018],
            [s * 0.142, 0.865, 0.01, 0.012, 0.012],
            [s * 0.14, 0.92, 0.014, 0.003, 0.003],
          ],
          { c: (t) => shade('#e6dcc0', 1 - t * 0.45), s: 6 },
        );
      }
      break;
    case 'spike':
      g.tube(
        [
          [0, 0.768, 0, 0.08, 0.09],
          [0, 0.79, 0, 0.082, 0.092],
          [0, 0.83, 0, 0.066, 0.073],
          [0, 0.87, 0, 0.034, 0.036],
          [0, 0.95, 0, 0.006, 0.006],
        ],
        { ...P, cell: 'dome' },
      );
      g.grid(
        14,
        2,
        (u, v) => {
          const [x, z] = around(u * 0.66 - 0.33, mid(0.112, 0.083, v), mid(0.1, 0.09, v));
          return [x, mid(0.615, 0.775, v), z];
        },
        {
          c,
          m: M.PAINTM,
          cell: 'mail',
          at: (u, v) => [u * 0.16 + 0.16, v * 0.5],
          flip: 1,
          back: { c: '#222' },
        },
      );
      break;
    case 'kabuto':
      g.tube(
        [
          [0, 0.764, 0, 0.083, 0.094],
          [0, 0.79, 0, 0.087, 0.097],
          [0, 0.826, 0, 0.073, 0.08],
          [0, 0.852, 0, 0.044, 0.048],
          [0, 0.864, 0, 0.01, 0.01],
        ],
        { ...P, cell: 'kabuto' },
      );
      g.grid(
        14,
        3,
        (u, v) => {
          const [x, z] = around(u * 0.7 - 0.35, mid(0.15, 0.086, v), mid(0.14, 0.093, v));
          return [x, mid(0.655, 0.782, v), z];
        },
        {
          c,
          team: 1,
          m: M.PAINTM,
          cell: 'lamellar',
          at: (u, v) => [u, v * 0.45],
          flip: 1,
          back: { c: '#222' },
        },
      );
      for (const s of [1, -1]) {
        g.tube(
          [
            [s * 0.012, 0.795, 0.1, 0.016, 0.007],
            [s * 0.05, 0.825, 0.108, 0.016, 0.006],
            [s * 0.085, 0.885, 0.108, 0.011, 0.005],
            [s * 0.095, 0.95, 0.1, 0.002, 0.002],
          ],
          { c: GOLD, m: M.METAL, s: 6 },
        );
      }
      g.ball(0, 0.795, 0.1, 0.02, 0.02, 0.01, { c: GOLD, m: M.METAL, s: 8, k: 4 });
      break;
    case 'cap':
      g.tube(
        [
          [0, 0.76, -0.004, 0.078, 0.086],
          [0, 0.79, 0, 0.08, 0.089],
          [0, 0.824, 0, 0.067, 0.075],
          [0, 0.85, 0, 0.038, 0.042],
          [0, 0.858, 0, 0.008, 0.008],
        ],
        { cell: 'jerkin', vr: [0.3, 0.75], s: 14 },
      );
      for (const s of [1, -1]) {
        g.ball(s * 0.072, 0.735, 0.004, 0.014, 0.04, 0.026, {
          cell: 'jerkin',
          vr: [0.4, 0.7],
          s: 6,
          k: 4,
        });
      }
      if (o.goggles) {
        g.tube(
          [
            [0, 0.787, 0.001, 0.084, 0.094],
            [0, 0.799, 0.001, 0.083, 0.093],
          ],
          { c: '#2e1d12', s: 14, open: 1 },
        );
        for (const s of [1, -1]) {
          g.cyl(s * 0.034, 0.79, 0.076, 0.027, 0.024, 0.024, {
            c: GOLD,
            m: M.METAL,
            r: [1.45, 0, 0],
            s: 10,
          });
          g.cyl(s * 0.034, 0.793, 0.098, 0.018, 0.016, 0.004, {
            c: '#9fd4e0',
            m: M.METAL,
            r: [1.45, 0, 0],
            s: 8,
          });
        }
      }
      break;
    case 'straw':
      g.grid(
        18,
        5,
        (u, v) => {
          const r = along([0.172, 0.128, 0.09, 0.081, 0.055, 0.004], v);
          const h = along([0, 0.018, 0.034, 0.062, 0.086, 0.093], v);
          const [x, z] = around(u, r);
          return [x, 0.772 + h + sin(u * TAU * 3) * 0.008 * (1 - v), z];
        },
        {
          flip: 1,
          ...TEAM,
          cell: 'straw',
          at: (u, v) => [u, along([0, 0.4, 0.64, 0.78, 0.9, 1], v)],
          back: { c: '#b08a50' },
        },
      );
      break;
  }
}

const kite = (v) => 0.5 * Math.min(1, Math.pow(Math.max(0, v) / 0.62, 0.62));
const wood = { cell: 'wood', c: '#b0a090', team: 0, m: 0 };

function shieldOn(g, type, a) {
  const o = { ...TEAM, a, back: wood };
  g.mark('shield').at(
    type === 'round' ? 0.247 : 0.238,
    0.435,
    type === 'round' ? 0.137 : 0.142,
    (k) => {
      if (type === 'round') {
        k.grid(
          18,
          3,
          (u, v) => {
            const [x, z] = around(u, 0.172 * (1 - v));
            return [x, z, 0.036 * (1 - Math.pow(1 - v, 2)) + (v > 0.6 ? 0.02 : 0)];
          },
          {
            ...o,
            cell: 'buckler',
            at: (u, v) => {
              const [x, z] = around(u, 0.5 * (1 - v));
              return [0.5 + x, 0.5 + z];
            },
          },
        );
      } else {
        k.grid(
          8,
          7,
          (u, v) => {
            const x = (u * 2 - 1) * kite(v) * 0.275;
            return [x, (v - 0.55) * 0.4, 0.02 - x * x * 2.2];
          },
          { ...o, cell: 'kite', at: (u, v) => [0.5 + (u * 2 - 1) * kite(v), v] },
        );
      }
    },
    { ry: type === 'round' ? 0.95 : 0.8, rx: -0.06 },
  );
}

// what the trunk, arms and legs wear
const DRESS = {
  tunic: { torso: 'tunic', arm: 'sleeve' },
  work: { torso: 'tunic', arm: 'bare' },
  jerkin: { torso: 'jerkin', arm: 'sleeve' },
  fur: { torso: 'fur', arm: 'bare' },
  robe: { torso: 'robe', arm: 'sleeve', long: 1 },
  mail: { torso: 'mail', arm: 'mailArm', metal: 1 },
  plate: { torso: 'plate', arm: 'plateArm', metal: 1, greaves: 1 },
  lamellar: { torso: 'lamellar', arm: 'plateArm', metal: 1, greaves: 1 },
};

// o: weapon, shield, helm, cape, seated, tunic colour, armour colour, dress, beard, hood
export function human(g, o = {}) {
  const arm = o.armour;
  const D =
    DRESS[
      o.dress ||
        (arm ? (o.helm === 'kabuto' ? 'lamellar' : o.helm === 'great' ? 'plate' : 'mail') : 'tunic')
    ];
  const C = o.tunic ? { c: o.tunic } : TEAM;
  const legC = o.legs || '#6a563f';
  const steel = D.metal ? { c: arm, m: M.PAINTM } : {};
  const leg = D.greaves
    ? { cell: 'greave', ...steel, c: shade(arm, 0.92) }
    : { cell: 'hose', c: legC };
  const boot = D.greaves ? { cell: 'greave', ...steel, c: shade(arm, 0.8) } : { cell: 'boot' };
  const wp = o.weapon;
  const pike = wp === 'spear' || wp === 'lance';
  const armed = wp && wp !== 'none' && wp !== 'bow';
  const bow = wp === 'bow';
  const step = o.still ? 0 : D.long ? 0.4 : 1;
  const sat = o.seated;
  const wide = o.wide || 0;
  const haul = o.haul; // haul: 'hip', or 'back' for a load across the shoulders
  // R: the right arm. G: what its fist holds, turned at the grip first where the weapon needs it. L: the left arm, still while it holds reins
  const R = [
    pike ? A.PIKE : armed ? A.HOLD : A.ARM,
    -0.155,
    0.6,
    0,
    haul === 'back' ? 0 : o.still || (sat && !armed && !bow) ? 0 : wp === 'staff' ? 0.25 : 1,
  ];
  const L = [
    A.ARMB,
    0.155,
    0.6,
    0,
    haul || o.still || o.reins ? 0 : o.shield ? 0.15 : bow ? 0.12 : 1,
  ];
  const foot = (s, x, y, z, q) =>
    g.tube(
      [
        [x - s * 0.004, y + 0.034, z - 0.042, 0.024, 0.024],
        [x, y + 0.04, z - 0.01, 0.035, 0.038],
        [x + s * 0.003, y + 0.031, z + 0.045, 0.037, 0.029],
        [x + s * 0.006, y + 0.021, z + 0.09, 0.03, 0.019],
        [x + s * 0.006, y + 0.018, z + 0.106, 0.015, 0.011],
        [x + s * 0.006, y + 0.018, z + 0.114, 0.003, 0.003],
      ],
      { ...boot, vr: [0.25, 0.5], s: 8, ...q },
    );
  // legs
  g.mark(sat ? 'seat' : 'leg');
  if (sat) {
    for (const s of [1, -1]) {
      const W = (a, b) => mid(a, b, wide); // the broader the back, the further the knees spread
      g.tube(
        [
          [s * W(0.225, 0.285), W(0.19, 0.245), W(0.1, 0.14), 0.043, 0.043],
          [s * W(0.205, 0.25), W(0.29, 0.315), W(0.13, 0.15), 0.05, 0.05],
          [s * 0.14, 0.35, 0.07, 0.06, 0.058],
          [s * 0.06, 0.365, 0, 0.062, 0.06],
        ],
        { ...leg, s: 8 },
      );
      g.tube(
        [
          [s * W(0.228, 0.375), W(0.06, 0.125), W(0.055, 0.1), 0.034, 0.037],
          [s * W(0.228, 0.335), W(0.13, 0.185), W(0.07, 0.115), 0.041, 0.045],
          [s * W(0.222, 0.28), W(0.2, 0.25), W(0.1, 0.14), 0.05, 0.051],
        ],
        { ...boot, s: 8 },
      );
      foot(s, s * W(0.228, 0.385), W(0.01, 0.075), W(0.075, 0.12), {});
    }
  } else {
    for (const [s, l, k] of [
      [1, A.LEGL, A.SHINL],
      [-1, A.LEGR, A.SHINR],
    ]) {
      const a = [l, s * 0.07, 0.38, 0, step];
      g.tube(
        [
          [s * 0.075, 0.185, 0.01, 0.043, 0.046],
          [s * 0.073, 0.25, 0.008, 0.049, 0.055],
          [s * 0.06, 0.32, 0, 0.05, 0.056],
          [s * 0.05, 0.365, 0, 0.036, 0.036],
        ],
        { ...leg, vr: [0, 1], s: 9, a },
      );
      const b = { a: [k, s * 0.075, 0.2, 0.01, step], b: a };
      g.tube(
        [
          [s * 0.076, 0.035, -0.006, 0.034, 0.038],
          [s * 0.076, 0.09, -0.004, 0.036, 0.042],
          [s * 0.076, 0.155, 0.002, 0.047, 0.052],
          [s * 0.076, 0.218, 0.008, 0.053, 0.056],
          [s * 0.076, 0.222, 0.008, 0.044, 0.046],
        ],
        { ...boot, vy: [0.0, 0.225], s: 9, ...b },
      );
      foot(s, s * 0.078, 0, 0, b);
    }
  }
  // trunk, belt and skirt
  g.mark('trunk').tube(
    [
      [0, 0.345, 0, 0.106, 0.084],
      [0, 0.4, 0, 0.103, 0.082],
      [0, 0.46, 0.003, 0.113, 0.088],
      [0, 0.525, 0.007, 0.131, 0.096],
      [0, 0.578, 0.003, 0.143, 0.09],
      [0, 0.612, -0.003, 0.128, 0.077],
      [0, 0.638, -0.004, 0.085, 0.06],
      [0, 0.655, -0.002, 0.047, 0.045],
    ],
    { ...C, ...steel, ...(D.metal ? { team: 1 } : {}), cell: D.torso, s: 16, vy: [0.36, 0.655] },
  );
  if (D.long) {
    skirt(g, 0.05, 0.4, 0.185, 0.108, { ...C, cell: 'robe', folds: 8, nu: 24, step });
  } else if (o.seated) {
    skirt(g, 0.27, 0.39, 0.2, 0.108, { ...C, still: 1 });
  } else {
    skirt(g, D.metal ? 0.235 : 0.215, 0.39, 0.16, 0.108, { ...C, step });
  }
  g.mark('belt').tube(
    [
      [0, 0.37, 0, 0.122, 0.105],
      [0, 0.407, 0, 0.114, 0.095],
    ],
    { c: '#4a2d19', s: 14, open: 1 },
  );
  g.box(0, 0.369, 0.1, 0.038, 0.036, 0.01, { c: GOLD, m: M.METAL });
  if (!D.metal && !D.long) {
    g.box(-0.085, 0.335, 0.066, 0.05, 0.06, 0.03, { cell: 'jerkin', r: [0, -0.7, 0], t: 0.85 });
  }
  // head
  g.mark('head');
  if (o.hood) {
    const c = { c: o.hood };
    g.tube(
      [
        [0, 0.53, -0.004, 0.163, 0.122],
        [0, 0.575, -0.004, 0.152, 0.115],
        [0, 0.625, -0.004, 0.118, 0.1],
        [0, 0.66, 0, 0.09, 0.09],
        [0, 0.705, 0.003, 0.091, 0.099],
        [0, 0.765, 0, 0.095, 0.104],
        [0, 0.815, -0.012, 0.08, 0.088],
        [0, 0.85, -0.034, 0.046, 0.056],
        [0, 0.864, -0.075, 0.012, 0.016],
        [0, 0.864, -0.09, 0.002, 0.002],
      ],
      { ...c, cell: 'hood', vy: [0.545, 0.862], s: 18, open: 1 },
    );
  } else {
    head(g, o.beard ? 'elder' : o.face || 'face');
    helmet(g, o);
  }
  if (o.beard) {
    g.tube(
      [
        [0, 0.7, 0.058, 0.046, 0.03],
        [0, 0.66, 0.08, 0.046, 0.03],
        [0, 0.6, 0.1, 0.032, 0.022],
        [0, 0.54, 0.108, 0.006, 0.006],
      ],
      {
        c: (t, a) => shade(o.beard, 0.75 + 0.3 * Math.pow(Math.abs(sin(a * 3.5)), 0.6)),
        m: M.FUR,
        s: 9,
      },
    );
  }
  if (o.plume) {
    g.flag(0, 0.97, -0.02, 0.22, 0.08, { tail: 0.1 });
  }
  if (o.cape) {
    cloak(g, { ...(o.cape === true ? TEAM : { c: o.cape }), seated: o.seated });
  }
  // arms
  const h =
    haul === 'back'
      ? [-0.25, 0.665, -0.045]
      : armed
        ? sat
          ? [-0.285, 0.475, 0.16]
          : [-0.225, 0.44, 0.17]
        : sat && !bow
          ? [-0.05, 0.43, 0.2]
          : [-0.2, 0.42, 0.13];
  const l =
    haul === 'back'
      ? [0.25, 0.665, -0.045]
      : haul
        ? [0.442, 0.43, 0.125]
        : bow
          ? [0.2, o.seated ? 0.6 : 0.54, 0.275]
          : o.reins
            ? [0.03, 0.44, 0.22]
            : [0.2, 0.43, 0.1];
  const S = D.metal ? { ...steel } : o.sleeve ? { c: o.sleeve } : C;
  const glove = D.metal ? { c: shade(arm, 0.75), m: M.METAL } : { cell: 'bare', vr: [0.46, 0.62] };
  g.mark('arm');
  for (const [s, p, e, a] of [
    [
      -1,
      h,
      haul === 'back'
        ? [-0.262, 0.54, 0.035]
        : armed
          ? sat
            ? [-0.24, 0.5, 0.02]
            : [wp === 'javelin' ? -0.168 : -0.215, 0.485, 0.02]
          : [-0.208, 0.49, 0.0],
      R,
    ],
    [
      1,
      l,
      haul === 'back'
        ? [0.262, 0.54, 0.035]
        : haul
          ? [0.33, 0.5, -0.07]
          : bow
            ? [0.23, l[1] - 0.02, 0.1]
            : [0.208, 0.49, 0.0],
      L,
    ],
  ]) {
    const c = p.map((v, i) => v + (e[i] - v) * 0.17);
    g.tube(
      [
        [...c, 0.025, 0.026],
        [mid(p[0], e[0], 0.5), mid(p[1], e[1], 0.5) - 0.004, mid(p[2], e[2], 0.5), 0.034, 0.035],
        [...e, 0.037, 0.037],
        [mid(e[0], s * 0.16, 0.55), mid(e[1], 0.6, 0.55), mid(e[2], 0, 0.55), 0.045, 0.044],
        [s * 0.152, 0.604, -0.002, 0.05, 0.046],
        [s * 0.1, 0.622, -0.002, 0.036, 0.038],
      ],
      { ...S, cell: D.arm, s: 9, a },
    );
    g.mark('hand')
      .ball(...p, 0.033, 0.036, 0.037, { ...glove, s: 8, k: 6, a })
      .mark('arm');
    if (D.greaves) {
      g.ball(s * 0.158, 0.598, -0.002, 0.071, 0.056, 0.072, {
        ...steel,
        cell: 'plateArm',
        vr: [0.4, 1],
        s: 12,
        k: 6,
        a,
      });
    }
  }
  // gear
  const [x, y, z] = h;
  const a = g.joints({ a: R }).a;
  const metal = { c: BLADE, m: M.METAL };
  g.mark('gear');
  if (wp === 'sword') {
    g.at(
      x,
      y,
      z,
      (k) => {
        const n = o.len || 0.44;
        k.box(0, 0.03, 0, 0.036, n * 0.82, 0.011, { ...metal, t: 0.8, a });
        k.box(0, 0.03 + n * 0.82, 0, 0.029, n * 0.15, 0.0088, { ...metal, t: 0.05, a });
        k.box(0, 0.04, 0.0055, 0.008, n * 0.7, 0.002, { c: '#8f979e', m: M.METAL, a });
        k.box(0, 0.018, 0, 0.12, 0.018, 0.024, { c: GOLD, m: M.METAL, a });
        k.rod([0, -0.055, 0], [0, 0.02, 0], 0.012, { c: LEATHER, a });
        k.ball(0, -0.064, 0, 0.018, 0.018, 0.018, { c: GOLD, m: M.METAL, s: 6, k: 4, a });
      },
      { rx: 0.55 },
    );
  }
  if (wp === 'sabre') {
    g.tube(
      [
        [x, y + 0.03, z + 0.01, 0.009, 0.02],
        [x, y + 0.12, z + 0.06, 0.008, 0.022],
        [x, y + 0.24, z + 0.1, 0.008, 0.024],
        [x, y + 0.36, z + 0.11, 0.007, 0.026],
        [x, y + 0.47, z + 0.085, 0.006, 0.022],
        [x, y + 0.56, z + 0.03, 0.003, 0.004],
      ],
      { ...metal, s: 6, a: R },
    );
    g.box(x, y + 0.032, z + 0.012, 0.075, 0.014, 0.06, { c: GOLD, m: M.METAL, a: R });
    g.rod([x, y + 0.04, z + 0.012], [x, y - 0.055, z - 0.02], 0.014, { c: LEATHER, a: R });
  }
  // spears stand upright in the fist; a rider rests the butt by the stirrup, above the animal's back
  if (pike) {
    const n = o.len || 0.8;
    const lance = wp === 'lance';
    const t = o.seated ? 0.3 : 0.16;
    const lo = o.seated ? -0.05 / n : -0.36;
    const q = (k) => [x, y + n * k, z + n * k * t];
    g.tube(
      [
        [...q(lo), 0.012, 0.012],
        [...q(0.75), 0.012, 0.012],
      ],
      { cell: 'wood', s: 6, a: R },
    );
    g.tube(
      [
        [...q(0.73), 0.014, 0.014],
        [...q(0.77), 0.03, 0.012],
        [...q(0.83), 0.02, 0.009],
        [...q(0.93), 0.002, 0.002],
      ],
      { ...metal, s: 6, a: R },
    );
    if (lance) {
      g.cyl(x, y + 0.045, z + 0.045 * t, 0.05, 0.018, 0.06, {
        c: STEEL,
        m: M.METAL,
        a: R,
        r: [t, 0, 0],
      });
    } else {
      g.ball(...q(0.71), 0.024, 0.02, 0.024, { ...TEAM, m: M.CLOTH, s: 6, k: 4, a: R });
    }
    if (o.pennant) {
      g.flag(...q(0.7), 0.34, 0.14, { b: R });
    }
  }
  if (wp === 'halberd') {
    g.tube(
      [
        [x, y - (o.seated ? 0.08 : 0.3), z - 0.01, 0.013, 0.013],
        [x, y + 0.56, z + 0.06, 0.013, 0.013],
      ],
      { cell: 'wood', s: 6, a: R },
    );
    g.box(x, y + 0.4, z + 0.1, 0.015, 0.14, 0.12, { ...metal, a: R });
    g.cone([x, y + 0.54, z + 0.055], [x, y + 0.7, z + 0.07], 0.018, { ...metal, a: R });
  }
  if (bow) {
    const X = l[0];
    const Y = l[1] - 0.56;
    const w = X - 0.035;
    const b = (y, z, r, x = X) => [x, Y + y, z, r, r * 0.92];
    g.tube(
      [
        b(0.24, 0.19, 0.006, w),
        b(0.3, 0.25, 0.012, X - 0.015),
        b(0.42, 0.29, 0.015),
        b(0.56, l[2], 0.017),
        b(0.7, 0.29, 0.015),
        b(0.82, 0.25, 0.012, X - 0.015),
        b(0.88, 0.19, 0.006, w),
      ],
      { cell: 'wood', c: '#d0b090', s: 6, a: L },
    );
    g.rod([w, Y + 0.25, 0.19], [w, Y + 0.87, 0.19], 0.003, { c: '#e9e0c8', s: 3, a: L });
    g.mark('pack').tube(
      [
        [-0.075, 0.38, -0.13, 0.036, 0.036],
        [0.04, 0.62, -0.145, 0.046, 0.046],
      ],
      { cell: 'jerkin', s: 9 },
    );
    for (let i = 0; i < 4; i++) {
      const p = [0.028 + i * 0.012, 0.6, -0.15 + (i % 2) * 0.02];
      const q = [0.075 + i * 0.02, 0.73 + (i % 2) * 0.02, -0.158 + (i % 2) * 0.025];
      g.rod(p, q, 0.005, { c: '#c9a878', s: 3 });
      g.box(q[0], q[1] - 0.03, q[2], 0.022, 0.045, 0.022, {
        c: i % 2 ? '#efe6d0' : '#b8402c',
        r: [0, 0.7, -0.35],
        t: 0.4,
      });
    }
  }
  if (wp === 'staff') {
    const w = { a: [A.WRIST, x, y, z, R[4]], b: R };
    g.tube(
      [
        [x, sat ? y - 0.09 : 0.02, z, 0.013, 0.013],
        [x, y + 0.06, z + 0.006, 0.015, 0.015],
        [x, 0.94, z, 0.017, 0.017],
      ],
      { cell: 'wood', s: 6, ...w },
    );
    for (const s of [1, -1]) {
      g.tube(
        [
          [x, 0.93, z, 0.013, 0.013],
          [x + s * 0.055, 0.985, z, 0.011, 0.011],
          [x + s * 0.045, 1.06, z, 0.003, 0.003],
        ],
        { c: BONE, s: 5, ...w },
      );
    }
    g.ball(x, 1.02, z, 0.034, 0.045, 0.034, { c: '#e59a2c', m: M.GLOW, k: 5, ...w });
  }
  if (wp === 'javelin') {
    const w = { a: [A.JAVELIN, x, y, z], b: R };
    const q = (k) => [x - 0.026, y + k * 0.94, z + k * 0.34];
    g.tube(
      [
        [...q(-0.34), 0.01, 0.01],
        [...q(0.42), 0.011, 0.011],
      ],
      { cell: 'wood', s: 6, ...w },
    );
    g.tube(
      [
        [...q(0.4), 0.012, 0.012],
        [...q(0.44), 0.025, 0.01],
        [...q(0.56), 0.002, 0.002],
      ],
      { ...metal, s: 6, ...w },
    );
  }
  if (o.shield) {
    shieldOn(g, o.shield, L);
  }
  return g.mark('');
}

// what villagers bring home. Berries and grain ride in a basket on the hip, logs and meat lie across the shoulders,
// gold and stone hang from a yoke, so every load shows from every side
const wicker = (g, x, y, z, r, h, o = {}) => {
  g.tube(
    [
      [x, y - h, z, r * 0.72, r * 0.72],
      [x, y - h * 0.5, z, r * 0.92, r * 0.92],
      [x, y, z, r, r],
      [x, y + 0.006, z, r * 0.86, r * 0.86],
      [x, y - 0.012, z, 0.004, 0.004],
    ],
    { cell: 'straw', c: '#a97a42', vr: [0.45, 0.75], s: 12, ...o },
  );
  g.tube(
    [
      [x, y - 0.012, z, r * 1.03, r * 1.03],
      [x, y + 0.008, z, r * 1.05, r * 1.05],
      [x, y + 0.012, z, r * 0.94, r * 0.94],
    ],
    { c: '#7d5429', m: M.THATCH, s: 12, open: 1, ...o },
  );
};

const lumps = (g, x, y, z, r, list, o) =>
  list.forEach(([a, d, u, s, c, sy = 0.8], i) =>
    g.ball(x + sin(a) * d * r, y + u, z + cos(a) * d * r, s, s * sy, s * 0.92, {
      c,
      s: 6,
      k: 4,
      r: [a, i, a * 2],
      ...o,
    }),
  );

export function carrier(g, load) {
  const yoke = load === 'gold' || load === 'stone';
  const hip = load === 'berries' || load === 'grain';
  human(g, {
    dress: 'work',
    helm: 'straw',
    legs: '#7a6248',
    weapon: 'none',
    haul: hip ? 'hip' : 'back',
  });
  g.mark('gear');
  if (hip) {
    const x = 0.28;
    const y = 0.475;
    const z = 0.137;
    const r = 0.103;
    wicker(g, x, y, z, r, 0.15);
    if (load === 'berries') {
      lumps(g, x, y, z, r, [
        [0, 0, 0.03, 0.062, '#a82b45'],
        ...Array.from({ length: 9 }, (_, i) => [
          i * 0.698,
          0.6,
          0.012 + (i % 3) * 0.01,
          0.036,
          ['#b8324a', '#8f2140', '#c8485a', '#5d7d33'][i % 4],
          0.95,
        ]),
      ]);
    } else {
      for (let i = 0; i < 13; i++) {
        const a = i * 2.4;
        const d = 0.75 * Math.sqrt(i / 13) * r;
        const p = [x + sin(a) * d * 0.7, y - 0.02, z + cos(a) * d * 0.7];
        const q = [
          x + 0.015 + sin(a) * d * 1.5,
          y + 0.15 + (i % 3) * 0.022,
          z + 0.04 + cos(a) * d * 1.5,
        ];
        const c = ['#d8ae4c', '#e6c468', '#c4963a'][i % 3];
        g.rod(p, q, 0.0065, { c: '#c9a24a', s: 4 });
        g.ball(q[0], q[1], q[2], 0.017, 0.042, 0.017, { c, s: 5, k: 4 });
      }
    }
  } else if (load === 'wood') {
    const y = 0.665;
    const z = -0.135;
    [
      [0, 0, 0.037, 0.33],
      [0.066, -0.004, 0.033, 0.3],
      [0.034, 0.058, 0.034, 0.34],
      [-0.03, 0.056, 0.028, 0.27],
    ].forEach(([dz, dy, r, n], i) => {
      const k = (i % 2 ? 1 : -1) * 0.02;
      const Z = z - dz * 0.9;
      const Y = y + dy;
      g.tube(
        [
          [-n + k, Y, Z, r, r],
          [k, Y + 0.003, Z, r * 1.04, r * 1.04],
          [n + k, Y, Z, r * 0.95, r * 0.95],
        ].map((p) => p),
        { cell: 'wood', c: ['#7c5532', '#6a4527', '#8a6039', '#74502f'][i], s: 8, up: [0, 1, 0] },
      );
      for (const e of [-1, 1]) {
        g.cyl(e * n + k + e * 0.001, Y, Z, r * 0.93, r * 0.93, 0.012, {
          c: '#dcb67c',
          r: [0, 0, 1.5708],
          s: 8,
        });
      }
    });
    for (const e of [-1, 1]) {
      g.tube(
        [
          [e * 0.15 - 0.012, y + 0.024, z - 0.012, 0.082, 0.078],
          [e * 0.15 + 0.012, y + 0.024, z - 0.012, 0.082, 0.078],
        ],
        { c: '#c9ab74', s: 10, open: 1 },
      );
    }
  } else if (load === 'meat') {
    const y = 0.672;
    const z = -0.135;
    g.tube(
      [
        [-0.27, y, z, 0.02, 0.02],
        [-0.21, y + 0.005, z - 0.005, 0.06, 0.062],
        [-0.08, y + 0.012, z - 0.012, 0.075, 0.078],
        [0.06, y + 0.012, z - 0.012, 0.07, 0.074],
        [0.17, y + 0.004, z - 0.004, 0.042, 0.044],
        [0.24, y, z, 0.024, 0.026],
      ],
      {
        c: (t) => col(t < 0.12 || t > 0.9 ? '#e2c4ae' : t > 0.3 && t < 0.5 ? '#c9705c' : '#ad4c3c'),
        s: 10,
      },
    );
    g.rod([0.22, y, z], [0.35, y, z], 0.016, { c: BONE, s: 6 });
    for (const k of [-1, 1]) {
      g.ball(0.36, y + k * 0.014, z, 0.02, 0.02, 0.022, { c: BONE, s: 6, k: 4 });
    }
    g.rod([-0.25, y, z], [-0.33, y, z], 0.015, { c: BONE, s: 6 });
    g.ball(-0.335, y, z, 0.022, 0.024, 0.022, { c: BONE, s: 6, k: 4 });
  } else {
    const y = 0.665;
    const z = -0.1;
    g.tube(
      [
        [-0.44, y - 0.02, z, 0.013, 0.013],
        [-0.2, y, z, 0.017, 0.017],
        [0.2, y, z, 0.017, 0.017],
        [0.44, y - 0.02, z, 0.013, 0.013],
      ],
      { cell: 'wood', c: '#a07448', s: 7, up: [0, 1, 0] },
    );
    for (const e of [-1, 1]) {
      const a = [e > 0 ? A.ARM : A.ARMB, e * 0.42, y - 0.02, z, 0.3];
      const x = e * 0.42;
      const b = 0.3;
      const r = 0.098;
      for (let i = 0; i < 3; i++) {
        const t = i * 2.094 + 0.5;
        g.rod([x, y - 0.02, z], [x + sin(t) * r, b, z + cos(t) * r], 0.0055, {
          c: '#d6bd8a',
          s: 4,
          a,
        });
      }
      wicker(g, x, b, z, r, 0.1, { a });
      const G = load === 'gold';
      lumps(
        g,
        x,
        b,
        z,
        r,
        G
          ? [
              [0, 0, 0.035, 0.052, '#f3c33c'],
              [0.4, 0.6, 0.012, 0.042, '#ffd95e'],
              [1.7, 0.6, 0.016, 0.038, '#dfa420'],
              [2.9, 0.62, 0.01, 0.044, '#f7cf4c'],
              [4.1, 0.6, 0.015, 0.04, '#ffe27e'],
              [5.3, 0.58, 0.012, 0.042, '#e8b02c'],
              [2.3, 0.3, 0.06, 0.034, '#ffe588'],
            ]
          : [
              [0.3, 0.3, 0.035, 0.062, '#b9bcc0'],
              [2.2, 0.55, 0.02, 0.054, '#8e9297'],
              [4.2, 0.5, 0.024, 0.058, '#a4a8ad'],
              [5.4, 0.62, 0.012, 0.044, '#cdd0d3'],
              [3.1, 0.2, 0.072, 0.042, '#c4c7ca'],
            ],
        { a, ...(G ? { m: M.METAL } : { s: 5, k: 3, m: M.STONE }) },
      );
    }
  }
  g.mark('');
}

// the risen dead: a painted skull and rib cage on bone limbs
export function skeleton(g) {
  const B = { c: BONE, s: 6 };
  const bone = (p, q, r, o) => {
    const m = p.map((k, i) => (k + q[i]) / 2);
    g.tube(
      [
        [...p, r * 1.5, r * 1.5],
        [...p.map((k, i) => mid(k, q[i], 0.15)), r, r],
        [...m, r * 0.85, r * 0.85],
        [...q.map((k, i) => mid(k, p[i], 0.15)), r, r],
        [...q, r * 1.5, r * 1.5],
      ],
      { ...B, ...o },
    );
  };
  const R = [A.HOLD, -0.14, 0.6, 0];
  const L = [A.ARMB, 0.14, 0.6, 0, 0.15];
  g.mark('leg');
  for (const [s, l, k] of [
    [1, A.LEGL, A.SHINL],
    [-1, A.LEGR, A.SHINR],
  ]) {
    const a = [l, s * 0.07, 0.38, 0];
    const b = { a: [k, s * 0.075, 0.2, 0.01], b: a };
    bone([s * 0.06, 0.38, 0], [s * 0.072, 0.2, 0.012], 0.018, { a });
    bone([s * 0.072, 0.2, 0.012], [s * 0.074, 0.035, -0.005], 0.016, b);
    g.tube(
      [
        [s * 0.075, 0.025, -0.03, 0.018, 0.018],
        [s * 0.078, 0.022, 0.05, 0.026, 0.014],
        [s * 0.08, 0.014, 0.1, 0.02, 0.008],
      ],
      { ...B, ...b },
    );
  }
  g.mark('trunk').tube(
    [
      [0, 0.345, 0, 0.088, 0.062],
      [0, 0.39, 0, 0.06, 0.046],
      [0, 0.45, 0.003, 0.1, 0.078],
      [0, 0.53, 0.005, 0.122, 0.088],
      [0, 0.59, 0, 0.12, 0.076],
      [0, 0.625, -0.004, 0.07, 0.05],
      [0, 0.65, -0.002, 0.025, 0.025],
    ],
    { cell: 'ribs', s: 16, vy: [0.3, 0.65] },
  );
  g.mark('head');
  head(g, 'skull');
  skirt(g, 0.2, 0.39, 0.145, 0.094, { ...TEAM, folds: 5 });
  g.mark('belt').tube(
    [
      [0, 0.368, 0, 0.108, 0.094],
      [0, 0.402, 0, 0.104, 0.092],
    ],
    { c: '#33241a', s: 12, open: 1 },
  );
  g.mark('arm');
  bone([-0.128, 0.592, 0], [-0.21, 0.485, 0.02], 0.015, { a: R });
  bone([-0.21, 0.485, 0.02], [-0.222, 0.448, 0.142], 0.0125, { a: R });
  bone([0.128, 0.592, 0], [0.195, 0.49, 0], 0.015, { a: L });
  bone([0.195, 0.49, 0], [0.2, 0.43, 0.1], 0.013, { a: L });
  g.mark('hand');
  for (const [q, w] of [
    [[-0.225, 0.44, 0.17], R],
    [[0.2, 0.43, 0.1], L],
  ]) {
    g.ball(...q, 0.026, 0.03, 0.03, { ...B, k: 4, a: w });
  }
  const a = g.joints({ a: R }).a;
  g.mark('gear').at(
    -0.225,
    0.44,
    0.17,
    (k) => {
      k.box(0, 0.02, 0, 0.036, 0.4, 0.011, { c: '#8a7f62', m: M.METAL, t: 0.5, a });
      k.box(0, 0.012, 0, 0.1, 0.018, 0.022, { c: '#6b5a34', m: M.METAL, a });
      k.rod([0, -0.06, 0], [0, 0.02, 0], 0.011, { c: '#33241a', a });
    },
    { rx: 0.55 },
  );
  shieldOn(g, 'round', L);
  g.mark('');
}

// seated rider; y is where the ground would be, the saddle is .33 above it
export const rider = (g, x, y, z, s, o) =>
  g.at(x, y, z, (k) => human(k, { seated: 1, reins: 1, ...o }), { s, bob: 0.07 });
