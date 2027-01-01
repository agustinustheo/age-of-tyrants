// A sculpting kit that knows the walls, roofs and doors of one style.
import type { FactionId } from '@tyrants/sim';
import { BONE, GOLD, WOOD } from '../people/colours.ts';
import { M } from '../shape/channels.ts';
import { col } from '../shape/colour.ts';
import { Geo } from '../shape/geo.ts';
import type { Flag, Vec } from '../shape/types.ts';
import type { Style } from './styles.ts';
import { STYLES } from './styles.ts';

export class Kit extends Geo {
  readonly st: Style;

  constructor(style: FactionId) {
    super();
    this.st = STYLES[style];
  }

  W<O extends object>(o: O = {} as O): Look & O {
    return { c: this.st.wall, m: this.st.wm, ...o };
  }

  T<O extends object>(o: O = {} as O): Look & O {
    return {
      c: this.st.trim,
      m: this.st.kind === 'pagoda' || this.st.kind === 'norse' ? M.WOOD : this.st.wm,
      ...o,
    };
  }

  R<O extends object>(o: O = {} as O): Look & O {
    return { c: this.st.roof, m: M.TILE, ...o };
  }

  plinth(w: number, d: number, h = 0.12): void {
    this.box(0, -0.7, 0, w, 0.7 + h, d, { c: this.st.base, m: M.STONE, t: 0.98 });
  }

  gable(
    x: number,
    y: number,
    z: number,
    w: number,
    d: number,
    h: number,
    o: GableOptions = {},
  ): void {
    // ridge along the longer side
    const lx = o.x ?? w >= d;
    const ov = o.ov ?? 0.12;
    const W = (lx ? w : d) / 2 + ov;
    const D = (lx ? d : w) / 2 + ov;
    const r = o.c ? { c: o.c, m: o.m ?? M.TILE } : this.R();
    this.at(
      x,
      y,
      z,
      (g) => {
        const s = ((-ov * h) / (D - ov)) * 0.9;
        const th = 0.07;
        for (const q of [1, -1]) {
          const P = [
            [-W, s, q * D],
            [W, s, q * D],
            [W, h, 0],
            [-W, h, 0],
          ];
          const N = P.map((p) => [p[0], p[1] - th, p[2]]);
          g.face(q > 0 ? P : [...P].reverse(), r);
          g.face(q > 0 ? [...N].reverse() : N, { c: this.st.wood, m: M.WOOD });
          g.face(q > 0 ? [N[0], N[1], P[1], P[0]] : [N[1], N[0], P[0], P[1]], { c: this.st.trim });
        }
        const a = W - ov;
        for (const q of [1, -1]) {
          const T = [
            [q * a, 0, D - ov],
            [q * a, 0, -(D - ov)],
            [q * a, h * 0.97, 0],
          ];
          g.face(q > 0 ? T : [...T].reverse(), this.W());
          for (const e of [1, -1]) {
            g.tube(
              [
                [q * W, s - th, e * D, 0.035, 0.045],
                [q * W, h, 0, 0.035, 0.045],
              ],
              { c: this.st.trim, m: M.WOOD, s: 4 },
            );
            if (this.st.kind === 'norse' && !o.bare) {
              g.tube(
                [
                  [q * W, h * 0.92, 0, 0.04, 0.04],
                  [q * (W + 0.1), h + 0.2, 0, 0.05, 0.05],
                  [q * (W + 0.24), h + 0.32, 0, 0.035, 0.045],
                  [q * (W + 0.36), h + 0.27, 0, 0.01, 0.01],
                ],
                { c: this.st.trim, m: M.WOOD, s: 5 },
              );
            }
          }
        }
        g.box(0, h - 0.03, 0, W * 2, 0.07, 0.09, { c: this.st.trim, m: M.WOOD });
        if (this.st.kind === 'norse') {
          for (const q of [1, -1]) {
            g.face(
              q > 0
                ? [
                    [-W, h * 0.55, q * D * 0.47],
                    [W, h * 0.55, q * D * 0.47],
                    [W, h + 0.045, 0],
                    [-W, h + 0.045, 0],
                  ]
                : [
                    [W, h * 0.55, q * D * 0.47],
                    [-W, h * 0.55, q * D * 0.47],
                    [-W, h + 0.045, 0],
                    [W, h + 0.045, 0],
                  ],
              { c: '#edf2f5' },
            );
          }
        }
      },
      { ry: lx ? 0 : Math.PI / 2 },
    );
  }

  pagoda(x: number, y: number, z: number, w: number, d: number, h: number, ov = 0.3): void {
    // concave hip roof with lifted corners
    const L = 4;
    const ring = (t: number): Vec[] => {
      const k = Math.pow(1 - t, 1.55);
      const a = (w / 2 + ov) * (k * 0.8 + 0.2 * (1 - t)) + 0.02;
      const b = (d / 2 + ov) * (k * 0.8 + 0.2 * (1 - t)) + 0.02;
      const lift = Math.pow(1 - t, 3) * 0.16;
      const Y = t * h;
      return [
        [-a, Y + lift, -b],
        [0, Y, -b],
        [a, Y + lift, -b],
        [a, Y, 0],
        [a, Y + lift, b],
        [0, Y, b],
        [-a, Y + lift, b],
        [-a, Y, 0],
      ];
    };
    this.at(x, y, z, (g) => {
      for (let i = 0; i < L; i++) {
        const A1 = ring(i / L);
        const B = ring((i + 1) / L);
        for (let j = 0; j < 8; j++) {
          const q = (j + 1) % 8;
          g.face([A1[q], A1[j], B[j], B[q]], this.R());
        }
      }
      const A1 = ring(0);
      g.face(
        A1.map((p) => [p[0], p[1] - 0.03, p[2]]),
        { c: this.st.trim },
      );
      for (let j = 0; j < 8; j++) {
        const q = (j + 1) % 8;
        g.rod(A1[j], A1[q], 0.03, { c: GOLD, s: 4 });
      }
      g.cone([0, h - 0.05, 0], [0, h + 0.28, 0], 0.06, { c: GOLD, m: M.METAL });
    });
  }

  // roof for a rectangular block
  roof(
    x: number,
    y: number,
    z: number,
    w: number,
    d: number,
    h: number,
    o: { flat?: Flag } = {},
  ): void {
    const k = this.st.kind;
    if (k === 'pagoda') {
      return this.pagoda(x, y, z, w, d, h * 0.85);
    }
    if (k === 'dome') {
      this.crenel(x, y, z, w, d, 0.12, 0.1);
      const r = Math.min(w, d) * 0.4;
      if (!o.flat) {
        this.cyl(x, y, z, r * 1.06, r * 1.02, 0.14, this.W({ s: 14 }));
        this.ball(x, y + 0.12, z, r, r * 0.95, r, {
          half: 1,
          c: this.st.roof,
          m: M.PLAIN,
          s: 14,
          k: 6,
        });
        this.finial(x, y + 0.12 + r * 0.93, z);
      }
      return;
    }
    if (k === 'spike' || k === 'gothic') {
      this.gable(x, y, z, w, d, h * (k === 'gothic' ? 1.7 : 1.05), { ov: 0.06 });
      const lx = w >= d;
      const n = Math.max(2, Math.round(Math.max(w, d) / 0.45));
      for (let i = 0; i <= n; i++) {
        const p = (i / n - 0.5) * Math.max(w, d);
        this.cone(
          [x + (lx ? p : 0), y + h * (k === 'gothic' ? 1.68 : 1.03), z + (lx ? 0 : p)],
          [x + (lx ? p : 0), y + h * (k === 'gothic' ? 1.68 : 1.03) + 0.24, z + (lx ? 0 : p)],
          0.035,
          { c: k === 'gothic' ? BONE : '#222', m: M.METAL },
        );
      }
      return;
    }
    this.gable(x, y, z, w, d, h * (k === 'steep' ? 1.65 : k === 'norse' ? 1.45 : 1.1), {
      ov: k === 'steep' ? 0.2 : 0.14,
    });
  }

  finial(x: number, y: number, z: number, s = 1): void {
    this.rod([x, y - 0.02, z], [x, y + 0.26 * s, z], 0.018 * s, { c: GOLD, m: M.METAL });
    this.ball(x, y + 0.08 * s, z, 0.05 * s, 0.05 * s, 0.05 * s, {
      c: GOLD,
      m: M.METAL,
      s: 6,
      k: 4,
    });
  }

  cap(x: number, y: number, z: number, r: number, h: number): void {
    // tower top
    const k = this.st.kind;
    if (k === 'dome') {
      this.cyl(x, y, z, r * 1.12, r * 1.12, 0.07, this.W({ s: 10 }));
      this.ball(x, y + 0.06, z, r, r * 1.05, r, { half: 1, c: this.st.roof, s: 12, k: 6 });
      this.finial(x, y + r * 1.05 + 0.04, z, 1.2);
    } else if (k === 'pagoda') {
      this.pagoda(x, y, z, r * 1.7, r * 1.7, h * 0.7, 0.24);
    } else if (k === 'spike') {
      this.cyl(x, y, z, r * 1.35, r * 1.35, 0.16, { c: this.st.trim, m: M.WOOD, s: 8, bot: 1 });
      this.cyl(x, y + 0.16, z, r * 1.1, 0, h * 0.85, this.R({ s: 8 }));
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * 6.283;
        this.cone(
          [x + Math.sin(a) * r * 1.25, y + 0.1, z + Math.cos(a) * r * 1.25],
          [x + Math.sin(a) * r * 1.75, y + 0.42, z + Math.cos(a) * r * 1.75],
          0.045,
          { c: '#2a2628', m: M.METAL },
        );
      }
      this.cone([x, y + h * 0.9, z], [x, y + h * 1.25, z], 0.03, { c: '#222', m: M.METAL });
    } else {
      const H = h * (k === 'gothic' ? 1.9 : k === 'steep' ? 1.6 : 1.25);
      this.cyl(x, y - 0.02, z, r * 1.32, 0, H, this.R({ s: k === 'gothic' ? 6 : 10, bot: 1 }));
      if (k === 'gothic') {
        this.cone([x, y + H * 0.96, z], [x, y + H * 1.12, z], 0.025, { c: BONE });
      } else {
        this.finial(x, y + H - 0.03, z);
      }
      if (k === 'norse') {
        this.cyl(x, y + H * 0.42, z, r * 0.8, 0.02, H * 0.6, { c: '#edf2f5', s: 10 });
      }
    }
  }

  crenel(x: number, y: number, z: number, w: number, d: number, h = 0.16, th = 0.1): void {
    const c = this.W();
    for (const [a, b, lw, ld] of [
      [0, d / 2, w, 0],
      [0, -d / 2, w, 0],
      [w / 2, 0, 0, d],
      [-w / 2, 0, 0, d],
    ]) {
      const L = lw || ld;
      const n = Math.max(2, Math.round(L / 0.3));
      this.box(x + a, y, z + b, lw ? w + th : th, h * 0.5, ld ? d + th : th, c);
      for (let i = 0; i < n; i++) {
        const p = ((i + 0.5) / n - 0.5) * L;
        this.box(
          x + a + (lw ? p : 0),
          y + h * 0.5,
          z + b + (ld ? p : 0),
          lw ? (L / n) * 0.55 : th,
          h * 0.6,
          ld ? (L / n) * 0.55 : th,
          c,
        );
      }
    }
  }

  tower(x: number, z: number, r: number, h: number, o: TowerOptions = {}): void {
    const sq = this.st.kind === 'pagoda' || this.st.kind === 'gothic' || o.sq;
    if (sq) {
      this.box(x, -0.6, z, r * 2.1, h + 0.6, r * 2.1, this.W({ t: 0.9 }));
      this.box(x, h - 0.02, z, r * 2.25, 0.08, r * 2.25, this.T());
    } else {
      this.cyl(x, -0.6, z, r * 1.12, r * 0.95, h + 0.6, this.W({ s: 12 }));
      this.cyl(x, h - 0.1, z, r * 0.95, r * 1.18, 0.12, this.T({ s: 12 }));
    }
    for (const a of o.win ?? [0, 1.57]) {
      this.win(x + Math.sin(a) * r * 1.0, h * 0.68, z + Math.cos(a) * r * 1.0, a);
      if (h > 2.4) {
        this.win(x + Math.sin(a) * r * 1.03, h * 0.38, z + Math.cos(a) * r * 1.03, a);
      }
    }
    if (o.open) {
      this.crenelRound(x, h, z, r * 1.15);
    } else {
      this.cap(x, h + 0.04, z, r, o.cap ?? r * 2);
    }
  }

  crenelRound(x: number, y: number, z: number, r: number): void {
    this.cyl(x, y, z, r, r, 0.06, this.W({ s: 12 }));
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * 6.283;
      this.box(
        x + Math.sin(a) * r * 0.9,
        y + 0.04,
        z + Math.cos(a) * r * 0.9,
        0.16,
        0.18,
        0.1,
        this.W({ r: [0, a, 0] }),
      );
    }
  }

  win(x: number, y: number, z: number, a: number, w = 0.09, h = 0.2): void {
    this.at(
      x,
      y,
      z,
      (g) => {
        g.box(0, -0.02, 0, w + 0.06, h + 0.06, 0.05, this.T());
        g.box(0, 0, 0.02, w, h, 0.02 + 0.02, { c: this.st.glow, m: M.GLOW });
      },
      { ry: a },
    );
  }

  door(x: number, y: number, z: number, a: number, w = 0.38, h = 0.92): void {
    this.at(
      x,
      y,
      z,
      (g) => {
        g.box(0, 0, 0, w + 0.12, h + 0.08, 0.09, this.T());
        g.box(0, 0, 0.03, w, h, 0.05, { c: this.st.wood, m: M.WOOD });
        g.box(0, h * 0.3, 0.06, w, 0.025, 0.03, { c: '#2a2725', m: M.METAL });
        g.box(0, h * 0.7, 0.06, w, 0.025, 0.03, { c: '#2a2725', m: M.METAL });
      },
      { ry: a },
    );
  }

  hall(x: number, z: number, w: number, d: number, h: number, o: HallOptions = {}): void {
    const k = this.st.kind;
    this.box(x, -0.6, z, w + 0.08, 0.6 + 0.14, d + 0.08, { c: this.st.base, m: M.STONE });
    this.box(x, 0.1, z, w, h - 0.1, d, this.W());
    if (k !== 'dome' && k !== 'spike') {
      for (const a of [1, -1]) {
        for (const b of [1, -1]) {
          this.box(x + (a * w) / 2, 0.1, z + (b * d) / 2, 0.08, h - 0.1, 0.08, {
            c: this.st.trim,
            m: M.WOOD,
          });
        }
      }
    }
    this.box(x, h - 0.07, z, w + 0.06, 0.08, d + 0.06, this.T());
    const n = Math.max(1, Math.round(w / 0.7));
    for (let i = 0; i < n; i++) {
      if (!(o.door === 'z' && n % 2 && i === n >> 1)) {
        this.win(x + ((i + 0.5) / n - 0.5) * w, h * 0.45, z + d / 2, 0);
      }
    }
    const q = Math.max(1, Math.round(d / 0.7));
    for (let i = 0; i < q; i++) {
      if (!(o.door === 'x' && q % 2 && i === q >> 1)) {
        this.win(x + w / 2, h * 0.45, z + ((i + 0.5) / q - 0.5) * d, 1.57);
      }
    }
    if (o.door === 'z') {
      this.door(x, 0.1, z + d / 2, 0, o.dw, o.dh);
    }
    if (o.door === 'x') {
      this.door(x + w / 2, 0.1, z, 1.57, o.dw, o.dh);
    }
    this.roof(x, h, z, w, d, o.rh ?? Math.min(w, d) * 0.45, o);
  }

  pole(x: number, y: number, z: number, h: number, w = 0.5): void {
    this.rod([x, y, z], [x, y + h, z], 0.022, { c: WOOD });
    this.finial(x, y + h, z, 0.7);
    this.flag(x, y + h - 0.02, z, w, w * 0.5);
  }

  crate(x: number, z: number, s = 0.22, y = 0): void {
    this.box(x, y, z, s, s, s, { c: '#8a6236', m: M.WOOD, r: [0, x * 3, 0] });
  }

  barrel(x: number, z: number, y = 0): void {
    this.cyl(x, y, z, 0.1, 0.1, 0.26, { c: '#7a5230', m: M.WOOD, s: 8 });
  }

  fence(x0: number, z0: number, x1: number, z1: number): void {
    const L = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.max(1, Math.round(L / 0.4));
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      this.rod(
        [x0 + (x1 - x0) * t, -0.4, z0 + (z1 - z0) * t],
        [x0 + (x1 - x0) * t, 0.42, z0 + (z1 - z0) * t],
        0.03,
        { c: this.st.wood },
      );
    }
    for (const y of [0.16, 0.33]) {
      this.rod([x0, y, z0], [x1, y, z1], 0.02, { c: this.st.wood });
    }
  }

  logs(x: number, z: number, n = 3, L = 0.7): void {
    for (let r = 0; r < n; r++) {
      for (let i = 0; i < n - r; i++) {
        this.tube(
          [
            [x - L / 2, 0.07 + r * 0.13, z + (i - (n - r - 1) / 2) * 0.15, 0.075, 0.075],
            [x + L / 2, 0.07 + r * 0.13, z + (i - (n - r - 1) / 2) * 0.15, 0.075, 0.075],
          ],
          { c: () => col('#7a5634'), m: M.WOOD, s: 7 },
        );
      }
    }
  }
}

/** Draws one building in the style of the kit. */
export type Layout = (g: Kit) => void;

/** Colour and material. */
interface Look {
  c: string;
  m: number;
}
interface GableOptions {
  /** Ridge along x; without it, along the longer side. */
  x?: boolean;
  /** How far the roof reaches over the walls. */
  ov?: number;
  c?: string;
  m?: number;
  /** Without the carved ends of a norse roof. */
  bare?: boolean;
}
interface TowerOptions {
  sq?: Flag;
  /** The sides that have windows, as angles. */
  win?: Vec;
  open?: Flag;
  cap?: number;
}
interface HallOptions {
  /** The side the door is on. */
  door?: 'x' | 'z';
  dw?: number;
  dh?: number;
  rh?: number;
  /** No dome on top. */
  flat?: Flag;
}
