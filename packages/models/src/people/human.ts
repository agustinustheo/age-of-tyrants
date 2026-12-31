// what the trunk, arms and legs wear
import { plume } from '../creatures/armour.ts';
import type { Cell } from '../paint/sheet.ts';
import { A, M } from '../shape/channels.ts';
import { shade } from '../shape/colour.ts';
import type { Geo } from '../shape/geo.ts';
import type { BallOptions, Colour, Flag, Joint, TubeOptions, Vec } from '../shape/types.ts';
import { cloak, skirt } from './cloth.ts';
import { BLADE, BONE, GOLD, LEATHER, mid, sin, STEEL, TEAM } from './colours.ts';
import type { Cut } from './gown.ts';
import { gown, sash } from './gown.ts';
import { hair, hoodDown, plaitBehind, plaitInFront } from './hair.ts';
import { helmet, humanHead } from './head.ts';
import { shieldOn } from './shield.ts';

const DRESS: Record<string, Dress> = {
  tunic: { torso: 'tunic', arm: 'sleeve' },
  work: { torso: 'tunic', arm: 'bare' },
  jerkin: { torso: 'jerkin', arm: 'sleeve' },
  fur: { torso: 'fur', arm: 'bare' },
  robe: { torso: 'robe', arm: 'sleeve', long: 1 },
  mail: { torso: 'mail', arm: 'mailArm', metal: 1 },
  plate: { torso: 'plate', arm: 'plateArm', metal: 1, greaves: 1 },
  lamellar: { torso: 'lamellar', arm: 'plateArm', metal: 1, greaves: 1 },
};

/** A leg down to the knee. `s` is 1 for the left and -1 for the right. */
export const thigh = (g: Geo, s: number, o: TubeOptions): Geo =>
  g.tube(
    [
      [s * 0.075, 0.185, 0.01, 0.043, 0.046],
      [s * 0.073, 0.25, 0.008, 0.049, 0.055],
      [s * 0.06, 0.32, 0, 0.05, 0.056],
      [s * 0.05, 0.365, 0, 0.036, 0.036],
    ],
    { vr: [0, 1], s: 9, ...o },
  );
/** From the knee to the ankle. */
export const shin = (g: Geo, s: number, o: TubeOptions): Geo =>
  g.tube(
    [
      [s * 0.076, 0.035, -0.006, 0.034, 0.038],
      [s * 0.076, 0.09, -0.004, 0.036, 0.042],
      [s * 0.076, 0.155, 0.002, 0.047, 0.052],
      [s * 0.076, 0.218, 0.008, 0.053, 0.056],
      [s * 0.076, 0.222, 0.008, 0.044, 0.046],
    ],
    { vy: [0.0, 0.225], s: 9, ...o },
  );
export const foot = (g: Geo, s: number, x: number, y: number, z: number, o: TubeOptions): Geo =>
  g.tube(
    [
      [x - s * 0.004, y + 0.034, z - 0.042, 0.024, 0.024],
      [x, y + 0.04, z - 0.01, 0.035, 0.038],
      [x + s * 0.003, y + 0.031, z + 0.045, 0.037, 0.029],
      [x + s * 0.006, y + 0.021, z + 0.09, 0.03, 0.019],
      [x + s * 0.006, y + 0.018, z + 0.106, 0.015, 0.011],
      [x + s * 0.006, y + 0.018, z + 0.114, 0.003, 0.003],
    ],
    { vr: [0.25, 0.5], s: 8, ...o },
  );
export const TRUNK: Vec[] = [
  [0, 0.345, 0, 0.106, 0.084],
  [0, 0.4, 0, 0.103, 0.082],
  [0, 0.46, 0.003, 0.113, 0.088],
  [0, 0.525, 0.007, 0.131, 0.096],
  [0, 0.578, 0.003, 0.143, 0.09],
  [0, 0.612, -0.003, 0.128, 0.077],
  [0, 0.638, -0.004, 0.085, 0.06],
  [0, 0.655, -0.002, 0.047, 0.045],
];
/** The same for a woman: as tall, a little narrower at the shoulders and the waist. */
export const WOMAN_TRUNK: Vec[] = [
  [0, 0.345, 0, 0.106, 0.084],
  [0, 0.4, 0, 0.097, 0.079],
  [0, 0.46, 0.003, 0.107, 0.086],
  [0, 0.525, 0.007, 0.124, 0.095],
  [0, 0.578, 0.003, 0.136, 0.088],
  [0, 0.612, -0.003, 0.124, 0.075],
  [0, 0.638, -0.004, 0.083, 0.059],
  [0, 0.655, -0.002, 0.045, 0.044],
];
/** Heights of the bottom and top of the painted tunic that close its neck. */
export const CLOSED: Vec = [0.36, 0.72];
/** An arm from the hand at p over the elbow at e to the shoulder, and the hand itself. */
export function arm(
  g: Geo,
  s: number,
  p: Vec,
  e: Vec,
  sleeve: TubeOptions,
  glove: BallOptions,
): void {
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
    { s: 9, ...sleeve },
  );
  g.mark('hand')
    .ball(p[0], p[1], p[2], 0.033, 0.036, 0.037, { s: 8, k: 6, ...glove })
    .mark('arm');
}
export const BARE: BallOptions = { cell: 'bare', vr: [0.46, 0.62] };
/** A bag on the belt. */
export const pouch = (g: Geo): Geo =>
  g.box(-0.085, 0.335, 0.066, 0.05, 0.06, 0.03, { cell: 'jerkin', r: [0, -0.7, 0], t: 0.85 });
export function belt(g: Geo): void {
  g.mark('belt').tube(
    [
      [0, 0.37, 0, 0.122, 0.105],
      [0, 0.407, 0, 0.114, 0.095],
    ],
    { c: '#4a2d19', s: 14, open: 1 },
  );
  g.box(0, 0.369, 0.1, 0.038, 0.036, 0.01, { c: GOLD, m: M.METAL });
}

export function womanHead(g: Geo, o: HumanOptions): void {
  humanHead(g, 'woman');
  hair(g, o.hair, o.haul === 'back');
  helmet(g, o);
}

// o: weapon, shield, helm, cape, seated, tunic colour, armour colour, dress, beard, hood
export function human(g: Geo, o: HumanOptions = {}): Geo {
  const plate = o.armour ?? STEEL;
  const D =
    DRESS[
      o.dress ||
        (o.armour
          ? o.helm === 'kabuto'
            ? 'lamellar'
            : o.helm === 'great'
              ? 'plate'
              : 'mail'
          : 'tunic')
    ];
  const C = o.tunic ? { c: o.tunic } : TEAM;
  const legC = o.legs || '#6a563f';
  const steel: { c?: Colour; m?: number } = D.metal ? { c: plate, m: M.PAINTM } : {};
  const leg: TubeOptions = D.greaves
    ? { cell: 'greave', ...steel, c: shade(plate, 0.92) }
    : { cell: 'hose', c: legC };
  const boot: TubeOptions = D.greaves
    ? { cell: 'greave', ...steel, c: shade(plate, 0.8) }
    : { cell: 'boot' };
  const wp = o.weapon;
  const pike = wp === 'spear' || wp === 'lance';
  const armed = wp && !['none', 'bow', 'crossbow'].includes(wp);
  const bow = wp === 'bow';
  const cross = wp === 'crossbow';
  const { cut } = o;
  const step = o.still ? 0 : cut ? cut.step : D.long ? 0.4 : 1;
  const bend = cut && step ? cut.bend : step;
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
  // both hands hold a crossbow, and all of it jerks back with the shot
  const kick: Joint = [A.RECOIL, 0, 0, 0, 0.2];
  const L = [
    A.ARMB,
    0.155,
    0.6,
    0,
    haul || o.still || o.reins ? 0 : o.shield ? 0.15 : bow ? 0.12 : 1,
  ];
  // legs
  g.mark(sat ? 'seat' : 'leg');
  if (sat) {
    for (const s of [1, -1]) {
      const W = (a: number, b: number) => mid(a, b, wide); // the broader the back, the further the knees spread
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
      foot(g, s, s * W(0.228, 0.385), W(0.01, 0.075), W(0.075, 0.12), boot);
    }
  } else {
    for (const [s, l, k] of [
      [1, A.LEGL, A.SHINL],
      [-1, A.LEGR, A.SHINR],
    ]) {
      const a = [l, s * 0.07, 0.38, 0, step];
      thigh(g, s, { ...leg, a });
      const b = { a: [k, s * 0.075, 0.2, 0.01, bend], b: a };
      shin(g, s, { ...boot, ...b });
      foot(g, s, s * 0.078, 0, 0, { ...boot, ...b });
    }
  }
  // trunk, belt and skirt
  g.mark('trunk').tube(o.woman ? WOMAN_TRUNK : TRUNK, {
    ...C,
    ...steel,
    ...(D.metal ? { team: 1 } : {}),
    cell: D.torso,
    s: 16,
    vy: o.woman ? CLOSED : [0.36, 0.655],
  });
  if (cut) {
    gown(g, cut, C);
  } else if (D.long) {
    skirt(g, 0.05, 0.4, 0.185, 0.108, { ...C, cell: 'robe', folds: 8, nu: 24, step });
  } else if (o.seated) {
    skirt(g, 0.27, 0.39, 0.2, 0.108, { ...C, still: 1 });
  } else {
    skirt(g, D.metal ? 0.235 : 0.215, 0.39, 0.16, 0.108, { ...C, step });
  }
  if (cut?.apron) {
    sash(g, cut.apron);
  } else {
    belt(g);
    if (!D.metal && !D.long) {
      pouch(g);
    }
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
  } else if (o.woman) {
    // under a load across the shoulders she bows her head
    g.at(0, 0.655, 0, (n) => n.at(0, -0.655, 0, (k) => womanHead(k, o)), {
      rx: haul === 'back' ? 0.15 : 0,
    });
    if (o.mantle) {
      hoodDown(g, o.mantle);
    }
    if (o.plait) {
      (o.plait === 'front' ? plaitInFront : plaitBehind)(g, o.hair);
    }
  } else {
    humanHead(g, o.beard ? 'elder' : o.face || 'face');
    helmet(g, o);
  }
  const { beard } = o;
  if (beard) {
    g.tube(
      [
        [0, 0.7, 0.058, 0.046, 0.03],
        [0, 0.66, 0.08, 0.046, 0.03],
        [0, 0.6, 0.1, 0.032, 0.022],
        [0, 0.54, 0.108, 0.006, 0.006],
      ],
      {
        c: (_, a) => shade(beard, 0.75 + 0.3 * Math.pow(Math.abs(sin(a * 3.5)), 0.6)),
        m: M.FUR,
        s: 9,
      },
    );
  }
  if (o.plume) {
    plume(
      g,
      [0, o.helm === 'spike' ? 0.88 : 0.835, -0.01],
      [0, 1, 0],
      o.plume === true ? 0.2 : Number(o.plume),
      {},
    );
  }
  if (o.cape) {
    cloak(g, { ...(o.cape === true ? TEAM : { c: o.cape }), seated: o.seated });
  }
  // arms
  const h =
    haul === 'back'
      ? [-0.25, 0.665, -0.045]
      : cross
        ? [-0.045, 0.485, 0.2]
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
        : cross
          ? [0.04, 0.495, 0.3]
          : bow
            ? [0.2, o.seated ? 0.6 : 0.54, 0.275]
            : o.reins
              ? [0.03, 0.44, 0.22]
              : [0.2, 0.43, 0.1];
  const S: TubeOptions = D.metal ? { ...steel } : o.sleeve ? { c: o.sleeve } : C;
  const glove: BallOptions = D.metal ? { c: shade(plate, 0.75), m: M.METAL } : BARE;
  g.mark('arm');
  const arms: [side: number, hand: Vec, elbow: Vec, joint: Joint][] = [
    [
      -1,
      h,
      haul === 'back'
        ? [-0.262, 0.54, 0.035]
        : cross
          ? [-0.215, 0.475, 0.045]
          : armed
            ? sat
              ? [-0.24, 0.5, 0.02]
              : [wp === 'javelin' ? -0.168 : -0.215, 0.485, 0.02]
            : [-0.208, 0.49, 0.0],
      cross ? kick : R,
    ],
    [
      1,
      l,
      haul === 'back'
        ? [0.262, 0.54, 0.035]
        : haul
          ? [0.33, 0.5, -0.07]
          : cross
            ? [0.205, 0.465, 0.12]
            : bow
              ? [0.23, l[1] - 0.02, 0.1]
              : [0.208, 0.49, 0.0],
      cross ? kick : L,
    ],
  ];
  for (const [s, p, e, a] of arms) {
    arm(g, s, p, e, { ...S, cell: D.arm, a }, { ...glove, a });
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
    const at = (k: number): [number, number, number] => [x, y + n * k, z + n * k * t];
    g.tube(
      [
        [...at(lo), 0.012, 0.012],
        [...at(0.75), 0.012, 0.012],
      ],
      { cell: 'wood', s: 6, a: R },
    );
    g.tube(
      [
        [...at(0.73), 0.014, 0.014],
        [...at(0.77), 0.03, 0.012],
        [...at(0.83), 0.02, 0.009],
        [...at(0.93), 0.002, 0.002],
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
      g.ball(...at(0.71), 0.024, 0.02, 0.024, { ...TEAM, m: M.CLOTH, s: 6, k: 4, a: R });
    }
    if (o.pennant) {
      g.flag(...at(0.7), 0.34, 0.14, { b: R });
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
    if (!o.seated) {
      // on foot it is the whole weapon: a wider edge, and a hook behind to pull riders down
      g.box(x, y + 0.375, z + 0.165, 0.011, 0.19, 0.035, { ...metal, a: R });
      g.cone([x, y + 0.47, z + 0.045], [x, y + 0.43, z - 0.06], 0.02, { ...metal, a: R });
    }
    g.cone([x, y + 0.54, z + 0.055], [x, y + 0.7, z + 0.07], 0.018, { ...metal, a: R });
  }
  if (bow) {
    const X = l[0];
    const Y = l[1] - 0.56;
    const w = X - 0.035;
    const b = (y: number, z: number, r: number, x = X): Vec => [x, Y + y, z, r, r * 0.92];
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
  if (cross) {
    crossbow(g, kick, !!D.greaves);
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
    const q = (k: number): Vec => [x - 0.026, y + k * 0.94, z + k * 0.34];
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

/** A crossbow held level before the chest, and a case of bolts on the back. The heavy one is of steel. */
function crossbow(g: Geo, a: Joint, heavy: boolean): void {
  const y = 0.515;
  const metal = { c: BLADE, m: M.METAL, a };
  const wide = heavy ? 0.24 : 0.2;
  const z = 0.47;
  g.box(0, y - 0.018, 0.33, 0.034, 0.04, 0.36, { cell: 'wood', a });
  g.box(0, y - 0.05, 0.19, 0.03, 0.05, 0.08, { cell: 'wood', a });
  g.tube(
    [
      [-wide, y + 0.012, z - 0.09, 0.005, 0.006],
      [-wide * 0.62, y + 0.012, z - 0.022, 0.011, 0.015],
      [0, y + 0.012, z, 0.015, 0.019],
      [wide * 0.62, y + 0.012, z - 0.022, 0.011, 0.015],
      [wide, y + 0.012, z - 0.09, 0.005, 0.006],
    ],
    { ...(heavy ? metal : { cell: 'wood', c: '#d0b090', a }), s: 6 },
  );
  for (const s of [1, -1]) {
    g.rod([s * wide, y + 0.012, z - 0.09], [0, y + 0.026, 0.27], 0.003, {
      c: '#e9e0c8',
      s: 3,
      a,
    });
  }
  g.rod([0, y + 0.03, 0.27], [0, y + 0.03, 0.5], 0.006, { c: '#c9a878', s: 4, a });
  g.cone([0, y + 0.03, 0.49], [0, y + 0.03, 0.545], 0.012, metal);
  // the stirrup in front, for the foot when it is drawn
  for (const [p, q] of [
    [
      [-0.028, y, 0.5],
      [-0.028, y, 0.56],
    ],
    [
      [0.028, y, 0.5],
      [0.028, y, 0.56],
    ],
    [
      [-0.028, y, 0.56],
      [0.028, y, 0.56],
    ],
  ]) {
    g.rod(p, q, 0.006, { ...metal, s: 4 });
  }
  g.mark('pack').box(-0.02, 0.4, -0.135, 0.1, 0.2, 0.05, {
    cell: 'jerkin',
    r: [0, 0, -0.35],
  });
  for (let i = 0; i < 4; i++) {
    const x = 0.026 + i * 0.02;
    g.rod([x, 0.58 - i * 0.008, -0.135], [x + 0.022, 0.65 - i * 0.008, -0.137], 0.007, {
      c: i % 2 ? '#efe6d0' : '#b8402c',
      s: 4,
    });
  }
}

// seated rider; y is where the ground would be, the saddle is .33 above it
export const rider = (g: Geo, x: number, y: number, z: number, s: number, o: HumanOptions): Geo =>
  g.at(x, y, z, (k) => human(k, { seated: 1, reins: 1, ...o }), { s, bob: 0.07 });

interface Dress {
  torso: Cell;
  arm: Cell;
  /** Down to the feet. */
  long?: Flag;
  metal?: Flag;
  greaves?: Flag;
}
export interface HumanOptions {
  weapon?:
    | 'none'
    | 'sword'
    | 'sabre'
    | 'spear'
    | 'lance'
    | 'halberd'
    | 'bow'
    | 'crossbow'
    | 'staff'
    | 'javelin';
  /** Length of the weapon. */
  len?: number;
  pennant?: Flag;
  shield?: 'round' | 'kite';
  dress?: 'tunic' | 'work' | 'jerkin' | 'fur' | 'robe' | 'mail' | 'plate' | 'lamellar';
  /** Colour of the armour; without it they wear cloth. */
  armour?: Colour;
  tunic?: Colour;
  sleeve?: Colour;
  legs?: Colour;
  helm?: string;
  helmC?: Colour;
  goggles?: Flag;
  hood?: Colour;
  /** Height of the feathers on the helmet, in the player's colour. */
  plume?: number | true;
  face?: Cell;
  beard?: Colour;
  /** A woman, how her skirt is cut, and where her plaited hair hangs. */
  woman?: Flag;
  cut?: Cut;
  hair?: Colour;
  plait?: 'front' | 'back';
  /** Colour of a hood that lies round the shoulders. */
  mantle?: Colour;
  /** True: in the player's colour. */
  cape?: Colour | boolean;
  seated?: Flag;
  /** How broad the animal's back is, 0 to 1. */
  wide?: number;
  reins?: Flag;
  still?: Flag;
  /** Carries a load on the hip, or across the shoulders. */
  haul?: 'hip' | 'back';
}
