// What the wonders are put together from: domes, arches, stairs and fires.
import { TAU } from '../../people/colours.ts';
import { M } from '../../shape/channels.ts';
import { mix } from '../../shape/colour.ts';
import { spline } from '../../shape/noise.ts';
import type { Colour, FaceOptions, Vec } from '../../shape/types.ts';
import type { Kit } from '../kit.ts';

/** Gold that still looks like gold in the shade. */
export const GILT = '#ffc648';
export const QUARTER = Math.PI / 2;

/** Draws the same on all four sides; +z is the front. */
export function sides4(g: Kit, draw: (g: Kit, side: number) => unknown): void {
  for (let i = 0; i < 4; i++) {
    g.at(0, 0, 0, (k) => draw(k, i), { ry: i * QUARTER });
  }
}

export const corners: readonly (readonly [number, number])[] = [
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];

/** A round body from [radius, height] points, such as a dome. */
export function lathe(
  g: Kit,
  x: number,
  y: number,
  z: number,
  profile: Vec[],
  o: FaceOptions & { s?: number; ribs?: number; rib?: Colour; ribR?: number } = {},
): void {
  const { s = 20, ribs = 0, rib = GILT, ribR = 0.03, ...look } = o;
  const P = spline(profile, 3);
  const n = P.length - 1;
  const at = (v: number): Vec => {
    const t = Math.min(1, Math.max(0, v)) * n;
    const i = Math.min(n - 1, Math.floor(t));
    return P[i].map((p, k) => p + (P[i + 1][k] - p) * (t - i));
  };
  g.at(x, y, z, (k) => {
    k.grid(
      s,
      n,
      (u, v) => {
        const [r, h] = at(v);
        return [Math.sin(u * TAU) * r, h, Math.cos(u * TAU) * r];
      },
      look,
    );
    for (let i = 0; i < ribs; i++) {
      const a = ((i + 0.5) / ribs) * TAU;
      k.tube(
        P.map(([r, h]) => [Math.sin(a) * r, h, Math.cos(a) * r, ribR, ribR]),
        { c: rib, m: M.METAL, s: 4 },
      );
    }
  });
}

/** An onion dome of radius 1 and height 1.75. */
const ONION: Vec[] = [
  [0.86, 0],
  [1, 0.28],
  [0.97, 0.62],
  [0.74, 0.98],
  [0.4, 1.26],
  [0.14, 1.5],
  [0.015, 1.75],
];

export function onion(
  g: Kit,
  x: number,
  y: number,
  z: number,
  r: number,
  o: Parameters<typeof lathe>[5] = {},
): void {
  lathe(
    g,
    x,
    y,
    z,
    ONION.map(([a, b]) => [a * r, b * r]),
    { c: g.st.roof, m: M.PLAIN, ...o },
  );
  g.finial(x, y + r * 1.68, z, r * 2);
}

export interface ArchOptions {
  /** What is seen through it. */
  fill?: Colour;
  fillM?: number;
  frame?: Colour;
  frameM?: number;
  /** Thickness of the frame. */
  r?: number;
  round?: boolean;
  /** A lit opening inside, this much smaller. */
  lit?: number;
}

/** An arch in a wall, its foot at the given point, turned by the angle. */
export function arch(
  g: Kit,
  [x, y, z]: Vec,
  ry: number,
  w: number,
  h: number,
  o: ArchOptions = {},
): void {
  const shape = (k: number): [number, number][] => {
    const W = (w / 2) * k;
    const top = h * (1 - (1 - k) * 0.6);
    const foot = Math.max(top * 0.35, top - w * k * (o.round ? 0.5 : 0.85));
    const half: [number, number][] = [[W, 0]];
    for (let i = 0; i <= 6; i++) {
      const t = i / 6;
      half.push(
        o.round
          ? [W * Math.cos(t * QUARTER), foot + (top - foot) * Math.sin(t * QUARTER)]
          : [W * (1 - Math.pow(t, 1.8)), foot + (top - foot) * Math.pow(t, 0.8)],
      );
    }
    return [
      ...half,
      ...half
        .slice(0, -1)
        .reverse()
        .map(([a, b]): [number, number] => [-a, b]),
    ];
  };
  const r = o.r ?? 0.05;
  g.at(
    x,
    y,
    z,
    (k) => {
      k.face(
        shape(1).map(([a, b]) => [a, b, 0.015]),
        { c: o.fill ?? '#241d1a', m: o.fillM ?? M.PLAIN },
      );
      if (o.lit) {
        k.face(
          shape(o.lit).map(([a, b]) => [a, b, 0.03]),
          { c: g.st.glow, m: M.GLOW },
        );
      }
      k.tube(
        shape(1).map(([a, b]) => [a, b, 0.02, r, r]),
        { c: o.frame ?? g.st.trim, m: o.frameM ?? g.st.wm, s: 5 },
      );
    },
    { ry },
  );
}

/** A burning bowl on a foot. */
export function fire(g: Kit, x: number, y: number, z: number, s = 1): void {
  g.cyl(x, y, z, 0.09 * s, 0.06 * s, 0.22 * s, { c: '#3a3230', m: M.METAL, s: 8 });
  g.cyl(x, y + 0.2 * s, z, 0.09 * s, 0.2 * s, 0.14 * s, { c: '#3a3230', m: M.METAL, s: 8 });
  flames(g, x, y + 0.3 * s, z, s * 0.16, g.st.glow, 3);
}

/** Tongues of fire as wide as twice `r`, the tallest in the middle. */
export function flames(g: Kit, x: number, y: number, z: number, r: number, c: Colour, n = 6): void {
  for (let i = 0; i <= n; i++) {
    const a = (i / n) * TAU + 0.5;
    const out = i === n ? 0 : r * 0.55;
    const h = i === n ? r * 3.1 : r * (1.7 + 0.5 * Math.sin(i * 2.3));
    const [u, v] = [x + Math.sin(a) * out, z + Math.cos(a) * out];
    const k = i === n ? 0.8 : 0.55;
    g.tube(
      [
        [u, y - r * 0.3, v, r * k * 0.8, r * k * 0.8],
        [u, y + h * 0.25, v, r * k, r * k],
        [u + r * 0.14, y + h * 0.6, v, r * k * 0.5, r * k * 0.5],
        [u - r * 0.05, y + h, v, 0.006, 0.006],
      ],
      { c: (t) => mix(c, '#fff0b0', 0.38 - t * 0.38), m: M.GLOW, s: 7 },
    );
  }
}

/** The way down from the top of a terrace, cut into all four sides, because a building can be turned. */
interface Stairs {
  w: number;
  /** How far from the middle the top step is. */
  near: number;
  c?: Colour;
  /** Only at the front. */
  front?: boolean;
}

const DEEP = 0.8;

/** The ground a wonder stands on: steps, each a little narrower. Returns how high it is. */
export function terrace(
  g: Kit,
  steps: [width: number, height: number, colour?: Colour][],
  way: Stairs,
): number {
  let y = -DEEP;
  const ways = way.front ? 1 : 4;
  const { near } = way;
  for (const [w, h, colour] of steps) {
    const tall = y === -DEEP ? h + DEEP : h;
    const o = { c: colour ?? g.st.base, m: M.STONE };
    const edge = w / 2 - near;
    g.box(0, y, 0, near * 2, tall, near * 2, o);
    sides4(g, (k, side) => {
      // the strips at the front and the back are as long as the whole step
      const half = side % 2 ? near : w / 2;
      if (side < ways) {
        const l = half - way.w / 2;
        for (const s of [1, -1]) {
          k.box(s * (way.w / 2 + l / 2), y, near + edge / 2, l, tall, edge, o);
        }
      } else {
        k.box(0, y, near + edge / 2, half * 2, tall, edge, o);
      }
    });
    y += tall;
  }
  const n = 8;
  const run = (steps[0][0] / 2 - near) / n;
  const rise = (y + DEEP) / (n + 1);
  for (let side = 0; side < ways; side++) {
    g.at(
      0,
      0,
      0,
      (k) => {
        for (let i = 0; i < n; i++) {
          k.box(0, -DEEP, near + (i + 0.5) * run, way.w, rise * (n - i), run, {
            c: way.c ?? g.st.base,
            m: M.PLAIN,
          });
        }
      },
      { ry: side * QUARTER },
    );
  }
  return y;
}

/** Blocks that lie inside the walls. Nobody sees them before the walls are gone. */
export function ruins(g: Kit, w: number, y: number, n = 16, colours?: Colour[]): void {
  const c = colours ?? [g.st.wall, g.st.base, g.st.trim];
  for (let i = 0; i < n; i++) {
    const a = i * 2.4;
    const r = (w / 2) * 0.82 * Math.sqrt((i + 0.5) / n);
    const s = 0.24 + 0.14 * Math.abs(Math.sin(i * 1.7));
    g.box(Math.sin(a) * r, y + 0.1 * Math.abs(Math.sin(i * 3.1)), Math.cos(a) * r, s * 1.5, s, s, {
      c: c[i % c.length],
      m: M.STONE,
      r: [Math.sin(i * 5.3) * 0.45, a * 1.7, Math.sin(i * 2.9) * 0.5],
    });
  }
}
