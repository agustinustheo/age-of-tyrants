// A villager who spears fish. The arms and the spear have to meet at every moment of the thrust, which one turn at the
// shoulder cannot do, so each picture of it is a pose of its own, and a variant of the model.
import { Vector3 } from 'three';
import { A, M } from '../shape/channels.ts';
import type { Geo } from '../shape/geo.ts';
import type { Joint, Surface, TubeOptions, Vec } from '../shape/types.ts';
import { skirt } from './cloth.ts';
import { cos, LEATHER, sin, TEAM } from './colours.ts';
import { gown, sash } from './gown.ts';
import { plaitInFront } from './hair.ts';
import { helmet, humanHead } from './head.ts';
import {
  arm,
  BARE,
  belt,
  CLOSED,
  foot,
  pouch,
  shin,
  thigh,
  TRUNK,
  WOMAN_TRUNK,
  womanHead,
} from './human.ts';
import type { Wears } from './villagers.ts';
import { MAN } from './villagers.ts';

/** The variants of the model. The thrust: drawn back, on the way, in the water, held there, drawn out, nearly ready. */
export const FISHER = { walk: 1, ready: 2, thrust: [3, 4, 5, 5, 4, 6] };

/** Where a body stands and what its arms do. Places are in front of a villager who stands at 0. */
interface Pose {
  /** How far the hips come forward, and down. */
  hips: [forward: number, down: number];
  /** The back bends forward, and turns to bring the right shoulder to the front. */
  lean: number;
  twist: number;
  /** The head looks down by this much. */
  nod: number;
  right: Vec;
  left: Vec;
  /** Where the elbows point. */
  elbows: [right: Vec, left: Vec];
  /** The spear points down by this much, and across to the middle. */
  dip: number;
  across: number;
}

const READY: Pose = {
  hips: [-0.02, 0.03],
  lean: 0.06,
  twist: -0.3,
  nod: 0.2,
  right: [-0.275, 0.62, -0.04],
  left: [0.23, 0.44, 0.23],
  elbows: [
    [-0.5, -0.8, -0.5],
    [0.6, -0.8, -0.2],
  ],
  dip: 0.56,
  across: 0.1,
};
const STRUCK: Pose = {
  hips: [0.045, 0.05],
  lean: 0.34,
  twist: 0.4,
  nod: 0.12,
  right: [-0.215, 0.45, 0.33],
  left: [0.265, 0.34, -0.03],
  elbows: [
    [-0.3, -1, 0.05],
    [0.5, 0.1, -1],
  ],
  dip: 0.82,
  across: 0.08,
};
const mixed = (a: Pose, b: Pose, t: number): Pose => {
  const n = (p: number, q: number) => p + (q - p) * t;
  const v = <T extends Vec>(p: T, q: T) => p.map((k, i) => n(k, q[i])) as T;
  return {
    hips: v(a.hips, b.hips),
    lean: n(a.lean, b.lean),
    twist: n(a.twist, b.twist),
    nod: n(a.nod, b.nod),
    right: v(a.right, b.right),
    left: v(a.left, b.left),
    elbows: [v(a.elbows[0], b.elbows[0]), v(a.elbows[1], b.elbows[1])],
    dip: n(a.dip, b.dip),
    across: n(a.across, b.across),
  };
};
/** Variants 3 to 6. */
const THRUST: Pose[] = [
  { ...mixed(READY, STRUCK, -0.16), right: [-0.28, 0.64, -0.075] },
  mixed(READY, STRUCK, 0.55),
  STRUCK,
  mixed(READY, STRUCK, 0.22),
];

/** From the hand to the points, and to the butt. */
const REACH = 0.72;
const BUTT = 0.36;
const spearDir = (p: Pick<Pose, 'dip' | 'across'>): Vec => [
  sin(p.across) * cos(p.dip),
  -sin(p.dip),
  cos(p.across) * cos(p.dip),
];
/** The hand and the points of the spear while it is in the water, for the splash. */
export const STRIKE: { hand: Vec; tip: Vec } = {
  hand: STRUCK.right,
  tip: STRUCK.right.map((k, i) => k + spearDir(STRUCK)[i] * REACH),
};

/** A long thin haft with two barbed prongs. It is drawn along +z, with the fist at 0. */
export function fishSpear(g: Geo, o: Surface = {}, reach = REACH, butt = BUTT): void {
  const n = reach - 0.15;
  g.tube(
    [
      [0, 0, -butt, 0.013, 0.013],
      [0, 0, n, 0.013, 0.013],
    ],
    { cell: 'wood', c: '#d9b995', s: 6, ...o },
  );
  g.tube(
    [
      [0, 0, n - 0.045, 0.018, 0.018],
      [0, 0, n + 0.012, 0.018, 0.018],
    ],
    { c: LEATHER, s: 6, ...o },
  );
  const steel: TubeOptions = { c: '#dfe5e9', m: M.CLOTH, s: 5, ...o };
  for (const s of [1, -1]) {
    g.tube(
      [
        [s * 0.004, 0, n, 0.009, 0.009],
        [s * 0.03, 0, n + 0.035, 0.0105, 0.0105],
        [s * 0.036, 0, n + 0.1, 0.01, 0.01],
        [s * 0.034, 0, reach, 0.002, 0.002],
      ],
      steel,
    );
    g.tube(
      [
        [s * 0.035, 0, n + 0.125, 0.006, 0.006],
        [s * 0.008, 0, n + 0.088, 0.002, 0.002],
      ],
      steel,
    );
  }
}

/** Lengths of the upper arm and the forearm, and of the thigh and the shin. */
const ARM = [0.128, 0.15];
const LEG = [Math.hypot(0.18, 0.01), Math.hypot(0.165, 0.016)];
/** How far along the line from a joint to a hand or foot the bend lies, and how far beside it. */
function bend([a, b]: number[], far: number): [along: number, beside: number] {
  const d = Math.min(far, (a + b) * 0.999);
  const x = (a * a - b * b + d * d) / (2 * d);
  return [x / d, Math.sqrt(Math.max(0, a * a - x * x))];
}
function elbow(from: Vec, hand: Vec, pole: Vec): Vec {
  const d = new Vector3(...hand).sub(new Vector3(...from));
  const [t, side] = bend(ARM, d.length());
  const out = new Vector3(...pole);
  out.addScaledVector(d, -out.dot(d) / d.lengthSq()).setLength(side);
  return from.map((k, i) => k + d.getComponent(i) * t + out.getComponent(i));
}

/** Draws f turned about a point. */
const turned = (g: Geo, [x, y, z]: Vec, rx: number, ry: number, f: (g: Geo) => void): Geo =>
  g.at(x, y, z, (k) => k.at(-x, -y, -z, f), { rx, ry });

const hose = (who: Wears): TubeOptions => ({ cell: 'hose', c: who.legs });
const BOOT: TubeOptions = { cell: 'boot' };

/** Planted legs: the left foot in front, the right one behind with its heel up. Gives how far each thigh turns. */
function planted(g: Geo, [forward, down]: Pose['hips'], who: Wears): Record<number, number> {
  const turns: Record<number, number> = {};
  for (const [s, z, lift, tip] of [
    [1, 0.1, 0, 0],
    [-1, -0.1, 0.022, 0.3],
  ]) {
    const hip = [s * 0.07, 0.38 - down, forward];
    const dy = 0.035 + lift - hip[1];
    const dz = z - 0.006 - hip[2];
    const far = Math.hypot(dy, dz);
    const [t, side] = bend(LEG, far);
    // the knee goes to the front of the line from the hip to the ankle
    const knee = [
      hip[1] + dy * t + (Math.abs(dz) < 1e-9 ? 0 : (dz / far) * side),
      hip[2] + dz * t + (-dy / far) * side,
    ];
    const up = Math.atan2(-(knee[1] - hip[2]), -(knee[0] - hip[1])) + Math.atan2(0.01, 0.18);
    const low =
      Math.atan2(-(z - 0.006 - knee[1]), -(0.035 + lift - knee[0])) + Math.atan2(-0.016, 0.165);
    turns[s] = up;
    g.at(hip[0], hip[1], hip[2], (k) => k.at(-hip[0], -0.38, 0, (q) => thigh(q, s, hose(who))), {
      rx: up,
    });
    g.at(0, knee[0], knee[1], (k) => k.at(0, -0.2, -0.01, (q) => shin(q, s, BOOT)), { rx: low });
    g.at(0, lift, z, (k) =>
      turned(k, [0, 0.035, -0.006], tip, 0, (q) => foot(q, s, s * 0.078, 0, 0, BOOT)),
    );
  }
  return turns;
}

/** Walking legs, as everybody has them. */
function walking(g: Geo, who: Wears): void {
  for (const [s, l, k] of [
    [1, A.LEGL, A.SHINL],
    [-1, A.LEGR, A.SHINR],
  ]) {
    const a = [l, s * 0.07, 0.38, 0, who.cut?.step ?? 1];
    const b = { a: [k, s * 0.075, 0.2, 0.01, who.cut?.bend ?? 1], b: a };
    thigh(g, s, { ...hose(who), a });
    shin(g, s, { ...BOOT, ...b });
    foot(g, s, s * 0.078, 0, 0, { ...BOOT, ...b });
  }
}

function hips(g: Geo, who: Wears, legs?: Record<number, number>): void {
  if (who.cut) {
    gown(g, { ...who.cut, hem: 0.15 }, { ...TEAM, legs }); // tucked up, out of the water
    sash(g, who.cut.apron ?? LEATHER);
    return;
  }
  skirt(g, 0.215, 0.39, 0.16, 0.108, { ...TEAM, ...(legs ? { still: 1, legs } : {}) });
  belt(g);
  pouch(g);
}
function chest(g: Geo, { woman, plait }: Wears): void {
  const look: TubeOptions = { ...TEAM, cell: 'tunic', s: 16, vy: woman ? CLOSED : [0.36, 0.655] };
  g.mark('trunk').tube(woman ? WOMAN_TRUNK : TRUNK, look);
  if (plait) {
    plaitInFront(g);
  }
}
function head(g: Geo, { woman, helm }: Wears): void {
  g.mark('head');
  if (woman) {
    womanHead(g, { helm });
  } else {
    humanHead(g);
    helmet(g, { helm });
  }
}
const SLEEVE: TubeOptions = { ...TEAM, cell: 'bare' };

/** On the way to the shoal, with the spear upright in the fist. */
function walk(g: Geo, who: Wears): void {
  const R: Joint = [A.ARM, -0.155, 0.6, 0, 0.12];
  const L: Joint = [A.ARMB, 0.155, 0.6, 0];
  g.mark('leg');
  walking(g, who);
  chest(g, who);
  hips(g, who);
  head(g, who);
  const h = [-0.235, 0.44, 0.15];
  g.mark('arm');
  arm(g, -1, h, [-0.215, 0.485, 0.02], { ...SLEEVE, a: R }, { ...BARE, a: R });
  arm(g, 1, [0.2, 0.43, 0.1], [0.208, 0.49, 0], { ...SLEEVE, a: L }, { ...BARE, a: L });
  const { a } = g.joints({ a: R });
  g.mark('gear').at(h[0], h[1], h[2], (k) => fishSpear(k, { a }), { rx: 0.12 - Math.PI / 2 });
}

function stand(g: Geo, p: Pose, who: Wears): void {
  const here = g.m.clone();
  g.mark('leg');
  const legs = planted(g, p.hips, who);
  g.at(0, -p.hips[1], p.hips[0], (k) => {
    hips(k, who, legs);
    turned(k, [0, 0.39, 0], p.lean, 0, (b) => {
      turned(b, [0, 0.655, 0], p.nod, 0, (h) => head(h, who));
      turned(b, [0, 0.39, 0], 0, p.twist, (t) => {
        chest(t, who);
        const back = t.m.clone().invert().multiply(here);
        const inside = (v: Vec) => new Vector3(...v).applyMatrix4(back).toArray();
        t.mark('arm');
        for (const [s, hand, pole] of [
          [-1, p.right, p.elbows[0]],
          [1, p.left, p.elbows[1]],
        ] as const) {
          const q = inside(hand);
          arm(t, s, q, elbow([s * 0.155, 0.6, 0], q, pole), SLEEVE, BARE);
        }
      });
    });
  });
  const [x, y, z] = p.right;
  g.mark('gear').at(x, y, z, (k) => fishSpear(k), { rx: p.dip, ry: p.across });
}

export function fisher(g: Geo, who: Wears = MAN): void {
  const pose = (v: number, f: (g: Geo) => void) => g.at(0, 0, 0, f, { v });
  pose(FISHER.walk, (k) => walk(k, who));
  pose(FISHER.ready, (k) => stand(k, READY, who));
  THRUST.forEach((p, i) => pose(3 + i, (k) => stand(k, p, who)));
  g.mark('');
}
