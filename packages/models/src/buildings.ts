// Buildings: one set of layouts, eight architectural styles. Origin is the footprint centre.
import { Geo, M, A, mix, shade, col } from './geo.js';
import { biped } from './creatures.js';
import { human } from './people.js';
import { NECK, REX } from './models.js';

const WHITE = '#fff';
const WOOD = '#6b4526';
const GOLD = '#d3a13a';
const BONE = '#d9cfae';
const DARK = '#1a1512';
const STEEL = '#8f959b';

export const STYLES = {
  iron: {
    wall: '#5b5a5e',
    wm: M.STONE,
    base: '#454449',
    trim: '#2b2a2e',
    roof: '#3a3436',
    kind: 'spike',
    wood: '#3f2d22',
    glow: '#ff9a3c',
  },
  emerald: {
    wall: '#7d5a37',
    wm: M.WOOD,
    base: '#6d6654',
    trim: '#4a3420',
    roof: '#5c6b3a',
    kind: 'steep',
    wood: '#5b3e25',
    glow: '#ffc25a',
  },
  ivory: {
    wall: '#e3cd9d',
    wm: M.STONE,
    base: '#cbb07c',
    trim: '#b98f4e',
    roof: '#2fa697',
    kind: 'dome',
    wood: '#7a4f2b',
    glow: '#ffd27a',
  },
  pale: {
    wall: '#4b505b',
    wm: M.STONE,
    base: '#383c45',
    trim: '#23252c',
    roof: '#2b2a36',
    kind: 'gothic',
    wood: '#322a2c',
    glow: '#8dff5a',
  },
  frost: {
    wall: '#6f4a2e',
    wm: M.WOOD,
    base: '#7b7f84',
    trim: '#3b2517',
    roof: '#57452f',
    kind: 'norse',
    wood: '#54351f',
    glow: '#ffb14a',
  },
  sapphire: {
    wall: '#b5ad9b',
    wm: M.STONE,
    base: '#8d8778',
    trim: '#6f6a5f',
    roof: '#35508c',
    kind: 'cone',
    wood: '#5f4128',
    glow: '#ffd27a',
  },
  jade: {
    wall: '#ece3cf',
    wm: M.PLAIN,
    base: '#8b8778',
    trim: '#a03a27',
    roof: '#2f7566',
    kind: 'pagoda',
    wood: '#7d2f20',
    glow: '#ffc65a',
  },
  sky: {
    wall: '#dcbf91',
    wm: M.STONE,
    base: '#b8966a',
    trim: '#8d5a30',
    roof: '#c8692f',
    kind: 'copper',
    wood: '#7a4c2a',
    glow: '#ffcf70',
  },
};

class Kit extends Geo {
  constructor(style) {
    super();
    this.st = STYLES[style];
  }

  W(o = {}) {
    return { c: this.st.wall, m: this.st.wm, ...o };
  }

  T(o = {}) {
    return {
      c: this.st.trim,
      m: this.st.kind === 'pagoda' || this.st.kind === 'norse' ? M.WOOD : this.st.wm,
      ...o,
    };
  }

  R(o = {}) {
    return { c: this.st.roof, m: M.TILE, ...o };
  }

  plinth(w, d, h = 0.12) {
    this.box(0, -0.7, 0, w, 0.7 + h, d, { c: this.st.base, m: M.STONE, t: 0.98 });
  }

  gable(x, y, z, w, d, h, o = {}) {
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
            if (this.st.kind === 'norse') {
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

  pagoda(x, y, z, w, d, h, ov = 0.3) {
    // concave hip roof with lifted corners
    const L = 4;
    const ring = (t) => {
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
  roof(x, y, z, w, d, h, o = {}) {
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

  finial(x, y, z, s = 1) {
    this.rod([x, y - 0.02, z], [x, y + 0.26 * s, z], 0.018 * s, { c: GOLD, m: M.METAL });
    this.ball(x, y + 0.08 * s, z, 0.05 * s, 0.05 * s, 0.05 * s, {
      c: GOLD,
      m: M.METAL,
      s: 6,
      k: 4,
    });
  }

  cap(x, y, z, r, h) {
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

  crenel(x, y, z, w, d, h = 0.16, th = 0.1) {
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

  tower(x, z, r, h, o = {}) {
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

  crenelRound(x, y, z, r) {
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

  win(x, y, z, a, w = 0.09, h = 0.2) {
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

  door(x, y, z, a, w = 0.38, h = 0.92) {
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

  hall(x, z, w, d, h, o = {}) {
    const k = this.st.kind;
    this.box(x, -0.6, z, w + 0.08, 0.6 + 0.14, d + 0.08, { c: this.st.base, m: M.STONE });
    this.box(x, 0.1, z, w, h - 0.1, d, this.W());
    if (k !== 'dome' && k !== 'spike' && k !== 'sapphire') {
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

  pole(x, y, z, h, w = 0.5) {
    this.rod([x, y, z], [x, y + h, z], 0.022, { c: WOOD });
    this.finial(x, y + h, z, 0.7);
    this.flag(x, y + h - 0.02, z, w, w * 0.5);
  }

  crate(x, z, s = 0.22, y = 0) {
    this.box(x, y, z, s, s, s, { c: '#8a6236', m: M.WOOD, r: [0, x * 3, 0] });
  }

  barrel(x, z, y = 0) {
    this.cyl(x, y, z, 0.1, 0.1, 0.26, { c: '#7a5230', m: M.WOOD, s: 8 });
  }

  fence(x0, z0, x1, z1) {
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

  logs(x, z, n = 3, L = 0.7) {
    for (let r = 0; r < n; r++) {
      for (let i = 0; i < n - r; i++) {
        this.tube(
          [
            [x - L / 2, 0.07 + r * 0.13, z + (i - (n - r - 1) / 2) * 0.15, 0.075, 0.075],
            [x + L / 2, 0.07 + r * 0.13, z + (i - (n - r - 1) / 2) * 0.15, 0.075, 0.075],
          ],
          { c: (t, a) => col('#7a5634'), m: M.WOOD, s: 7 },
        );
      }
    }
  }
}

const wallSeg = (g, w, d, h) => {
  g.box(0, -0.7, 0, w, 0.7 + h, d, g.W());
};

const B = {
  tc(g) {
    g.plinth(3.8, 3.8, 0.1);
    g.hall(-0.35, -0.45, 2.1, 1.9, 1.65, { door: 'z', dw: 0.5, dh: 0.98, rh: 0.85 });
    g.tower(1.2, -1.15, 0.48, 2.9);
    g.hall(1.05, 0.75, 1.15, 1.2, 1.2, { door: 'x' });
    g.box(-1.1, 0.1, 1.15, 1.2, 0.05, 0.9, { c: g.st.wood, m: M.WOOD });
    for (const [x, z] of [
      [-1.65, 0.75],
      [-0.55, 0.75],
      [-1.65, 1.55],
      [-0.55, 1.55],
    ]) {
      g.rod([x, 0, z], [x, 1.1, z], 0.04, { c: g.st.wood });
    }
    g.two(
      [
        [-1.75, 1.06, 1.65],
        [-0.45, 1.06, 1.65],
        [-0.45, 1.22, 0.65],
        [-1.75, 1.22, 0.65],
      ],
      { c: WHITE, team: 1, m: M.CLOTH },
    );
    g.crate(-1.4, 1.1, 0.24, 0.14);
    g.barrel(-0.9, 1.3, 0.14);
    g.barrel(-0.72, 1.1, 0.14);
    g.banner(-0.35, 1.6, 0.54, 0.34, 0.38);
    g.pole(1.65, 0, 1.65, 2.2, 0.6);
  },
  house(g) {
    g.hall(-0.1, -0.1, 1.25, 1.1, 1.16, { door: 'z', dw: 0.34, dh: 0.9 });
    g.box(0.45, 0.1, 0.1, 0.5, 0.8, 0.7, g.W());
    g.gable(0.45, 0.88, 0.1, 0.5, 0.7, 0.2, { ov: 0.06 });
    if (g.st.kind !== 'dome') {
      g.box(-0.45, 1.18, -0.25, 0.15, 0.62, 0.15, { c: g.st.base, m: M.STONE });
    }
    g.barrel(0.75, 0.7);
    g.crate(-0.7, 0.65, 0.18);
  },
  mill(g) {
    g.cyl(-0.1, -0.6, -0.1, 0.62, 0.48, 2.45, g.W({ s: 12 }));
    g.door(-0.1, 0.02, 0.5, 0, 0.36, 0.9);
    g.cap(-0.1, 1.84, -0.1, 0.5, 0.6);
    g.win(0.38, 1.0, -0.1, 1.57);
    const P = [A.SPIN, -0.1, 1.64, 0.55];
    g.rod([-0.1, 1.64, 0.3], [-0.1, 1.64, 0.6], 0.05, { c: WOOD });
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      const s = Math.sin(a);
      const c = Math.cos(a);
      g.rod([-0.1, 1.64, 0.57], [-0.1 + s * 0.95, 1.64 + c * 0.95, 0.57], 0.02, { c: WOOD, a: P });
      g.two(
        [
          [-0.1 + s * 0.2, 1.64 + c * 0.2, 0.57],
          [-0.1 + s * 0.95, 1.64 + c * 0.95, 0.57],
          [-0.1 + s * 0.95 + c * 0.24, 1.64 + c * 0.95 - s * 0.24, 0.55],
          [-0.1 + s * 0.2 + c * 0.24, 1.64 + c * 0.2 - s * 0.24, 0.55],
        ],
        { c: i % 2 ? '#efe5cb' : WHITE, team: i % 2 ? 0 : 1, m: M.CLOTH, a: P },
      );
    }
    for (const [x, z] of [
      [0.65, 0.6],
      [0.8, 0.35],
      [-0.75, 0.7],
    ]) {
      g.cyl(x, 0, z, 0.13, 0.09, 0.22, { c: '#cdb078', m: M.THATCH, s: 7 });
    }
  },
  lumber(g) {
    g.box(-0.35, -0.5, -0.3, 1.0, 0.55, 0.9, { c: g.st.base, m: M.STONE });
    for (const [x, z] of [
      [-0.8, -0.7],
      [0.1, -0.7],
      [-0.8, 0.1],
      [0.1, 0.1],
    ]) {
      g.rod([x, 0, z], [x, 1.1, z], 0.05, { c: g.st.wood });
    }
    g.gable(-0.35, 1.07, -0.3, 1.0, 0.9, 0.4);
    g.logs(0.55, 0.5, 4, 0.8);
    g.logs(-0.45, 0.7, 3, 0.6);
    g.cyl(0.62, -0.1, -0.45, 0.17, 0.15, 0.36, { c: '#7a5634', m: M.WOOD });
    g.box(0.64, 0.26, -0.42, 0.03, 0.26, 0.13, { c: STEEL, m: M.METAL, r: [0.5, 0.4, 0.2] });
    g.banner(-0.35, 1.05, 0.3, 0.22, 0.3);
  },
  mining(g) {
    g.box(-0.35, -0.5, -0.35, 0.95, 0.55, 0.85, { c: g.st.base, m: M.STONE });
    g.box(-0.35, 0.05, -0.55, 0.95, 0.96, 0.1, g.W());
    for (const x of [-0.8, 0.1]) {
      g.rod([x, 0, 0.05], [x, 1.06, 0.05], 0.05, { c: g.st.wood });
    }
    g.gable(-0.35, 1.02, -0.3, 0.95, 0.85, 0.3);
    for (let i = 0; i < 6; i++) {
      g.ball(
        0.45 + (i % 3) * 0.17,
        0.09 + (i > 2) * 0.14,
        0.45 + (i % 2) * 0.16,
        0.13,
        0.12,
        0.13,
        {
          c: i % 2 ? '#d9a429' : '#8b8a86',
          m: i % 2 ? M.METAL : M.STONE,
          lump: 0.25,
          seed: i,
          s: 5,
          k: 4,
        },
      );
    }
    g.box(-0.45, 0.14, 0.6, 0.5, 0.24, 0.34, { c: WOOD, m: M.WOOD, t: 1.15 });
    for (const s of [1, -1]) {
      for (const x of [-0.6, -0.3]) {
        g.at(
          x,
          0.12,
          0.6 + s * 0.2,
          (k) => k.cyl(0, 0, 0, 0.1, 0.1, 0.04, { c: '#3b2c1f', s: 8, bot: 1 }),
          { rx: 1.57 },
        );
      }
    }
    g.banner(-0.35, 1.02, 0.11, 0.22, 0.3);
  },
  farm(g) {
    g.box(0, -0.5, 0, 2.92, 0.53, 2.92, { c: '#6f5233', m: M.THATCH });
    for (let i = 0; i < 9; i++) {
      const x = -1.28 + i * 0.32;
      g.box(x, 0.02, 0, 0.17, 0.07, 2.7, { c: '#5d4329', m: M.THATCH });
      for (let j = 0; j < 12; j++) {
        const z = -1.25 + j * 0.228;
        const h = 0.2 + ((i * 7 + j * 5) % 4) * 0.035;
        const q = 0.055;
        g.two(
          [
            [x - q, 0.06, z],
            [x + q, 0.06, z],
            [x + q * 1.4, h, z + 0.04],
            [x - q * 1.4, h, z + 0.04],
          ],
          {
            c: ['#6f7d34', '#6f7d34', '#dfc05a', '#d6b24a'].map(col),
            m: M.THATCH,
            a: [A.FLAG, 0, 0, 0],
            w: [0, 0, 0.22, 0.22],
          },
        );
      }
    }
    for (const [a, b] of [
      [-1.42, -1.42],
      [1.42, -1.42],
      [1.42, 1.42],
      [-1.42, 1.42],
    ]) {
      g.rod([a, -0.2, b], [a, 0.32, b], 0.035, { c: g.st.wood });
    }
    g.at(1.0, 0, -1.0, (k) => {
      k.rod([0, 0, 0], [0, 0.8, 0], 0.025, { c: WOOD });
      k.rod([-0.25, 0.56, 0], [0.25, 0.56, 0], 0.02, { c: WOOD });
      k.ball(0, 0.82, 0, 0.08, 0.08, 0.08, { c: '#d9b46a', m: M.THATCH });
      k.two(
        [
          [-0.13, 0.2, 0],
          [0.13, 0.2, 0],
          [0.2, 0.62, 0],
          [-0.2, 0.62, 0],
        ],
        { c: WHITE, team: 1, m: M.CLOTH },
      );
    });
  },
  dock(g) {
    for (let x = -1.2; x <= 1.21; x += 0.8) {
      for (let z = -1.2; z <= 1.21; z += 0.8) {
        g.rod([x, -1.3, z], [x, 0.12, z], 0.06, { c: '#4a3220' });
      }
    }
    g.box(0, 0.08, 0, 2.8, 0.07, 2.8, { c: '#8a6238', m: M.WOOD });
    g.at(0, 0.1, 0, () => {
      g.hall(-0.55, -0.6, 1.4, 1.2, 1.2, { door: 'z', dw: 0.38, dh: 0.92 });
    });
    g.rod([1.0, 0.1, 0.8], [1.0, 1.8, 0.8], 0.055, { c: WOOD });
    g.rod([1.0, 1.75, 0.8], [0.35, 1.6, 1.35], 0.04, { c: WOOD });
    g.rod([0.38, 1.6, 1.32], [0.38, 0.55, 1.32], 0.01, { c: '#d8c79a' });
    g.crate(0.38, 1.32, 0.26, 0.32);
    g.barrel(1.1, -0.4, 0.15);
    g.barrel(1.1, -0.68, 0.15);
    g.crate(0.8, -0.9, 0.28, 0.15);
    for (let i = 0; i < 5; i++) {
      g.ball(-0.9 + i * 0.16, 0.22, 1.0, 0.09, 0.06, 0.12, {
        c: '#a9bcc4',
        m: M.METAL,
        s: 6,
        k: 4,
      });
    }
    g.pole(-1.25, 0.1, 1.25, 1.9, 0.5);
  },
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
    const nest = (x, y, z, r) => {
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
    const stall = (x, z, t, ry) =>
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
      g.ball(-0.9 + (i % 3) * 0.22, 0.11 + (i > 2) * 0.17, 0.85 + (i > 2) * 0.1, 0.11, 0.11, 0.11, {
        c: '#77736b',
        m: M.STONE,
        s: 6,
        k: 4,
      });
    }
    g.logs(-0.1, 1.15, 3, 0.8);
    for (const x of [-1.0, 0.6]) {
      g.banner(x, 1.6, -0.06, 0.26, 0.5);
    }
    g.pole(1.3, 0, -1.2, 2.4, 0.5);
  },
  shrine(g) {
    g.plinth(2.8, 2.8, 0.12);
    g.box(0, 0.1, 0, 2.4, 0.14, 2.4, { c: g.st.base, m: M.STONE });
    g.hall(0, -0.25, 1.5, 1.5, 1.45, { door: 'z', dw: 0.5, dh: 0.98, rh: 0.8 });
    for (const x of [-0.95, -0.48, 0.48, 0.95]) {
      g.cyl(x, 0.22, 0.85, 0.085, 0.07, 0.95, g.W({ s: 8 }));
      g.box(x, 1.15, 0.85, 0.22, 0.07, 0.22, g.T());
    }
    g.box(0, 1.2, 0.85, 2.2, 0.12, 0.34, g.W());
    g.ball(0, 1.5, 0.85, 0.15, 0.2, 0.15, { c: '#f0a02c', m: M.GLOW, s: 8, k: 6 });
    for (const s of [1, -1]) {
      g.cyl(s * 1.15, 0.1, 1.1, 0.1, 0.15, 0.3, { c: g.st.base, m: M.STONE });
      g.ball(s * 1.15, 0.48, 1.1, 0.09, 0.14, 0.09, { c: g.st.glow, m: M.GLOW, s: 6, k: 5 });
    }
    for (const s of [1, -1]) {
      g.banner(s * 0.72, 1.1, 0.92, 0.22, 0.55);
    }
  },
  university(g) {
    g.plinth(2.8, 2.8, 0.1);
    g.hall(-0.3, -0.35, 1.9, 1.4, 1.4, { door: 'z', dw: 0.42, dh: 0.95, rh: 0.6 });
    g.tower(0.95, 0.75, 0.42, 2.1, { open: 1 });
    g.at(
      0.95,
      2.25,
      0.75,
      (k) => {
        k.rod([0, 0, 0], [0, 0.22, 0], 0.05, { c: WOOD });
        k.tube(
          [
            [0, 0.15, -0.3, 0.05, 0.05],
            [0, 0.3, 0.1, 0.065, 0.065],
            [0, 0.45, 0.5, 0.085, 0.085],
          ],
          { c: GOLD, m: M.METAL, s: 8 },
        );
      },
      { ry: 0.8 },
    );
    g.box(-0.75, 0.08, 0.95, 0.5, 0.26, 0.34, { c: WOOD, m: M.WOOD });
    g.box(-0.75, 0.34, 0.95, 0.3, 0.04, 0.22, { c: '#f0e6cc', r: [0, 0.3, 0] });
    g.banner(-0.95, 1.3, 0.36, 0.26, 0.5);
    g.banner(0.35, 1.3, 0.36, 0.26, 0.5);
  },
  castle(g) {
    g.plinth(3.9, 3.9, 0.15);
    const k = g.st.kind;
    for (const [x, z, w, d] of [
      [0, 1.45, 2.8, 0.4],
      [0, -1.45, 2.8, 0.4],
      [1.45, 0, 0.4, 2.8],
      [-1.45, 0, 0.4, 2.8],
    ]) {
      g.box(x, -0.6, z, w, 2.3, d, g.W());
      g.crenel(x, 1.68, z, w > 1 ? w : 0.3, d > 1 ? d : 0.3, 0.2, 0.1);
    }
    for (const [x, z, h] of [
      [-1.48, -1.48, 3.5],
      [1.48, -1.48, 3.1],
      [-1.48, 1.48, 2.7],
      [1.48, 1.48, 2.7],
    ]) {
      g.tower(x, z, 0.44, h, { cap: 0.95 });
    }
    g.box(0, -0.5, -0.15, 1.8, 3.7, 1.8, g.W({ t: 0.94 }));
    g.box(0, 3.15, -0.15, 1.9, 0.1, 1.9, g.T());
    if (k === 'dome') {
      g.crenel(0, 3.2, -0.15, 1.8, 1.8, 0.2, 0.1);
      g.cyl(0, 3.2, -0.15, 0.82, 0.8, 0.25, g.W({ s: 16 }));
      g.ball(0, 3.42, -0.15, 0.85, 0.85, 0.85, { half: 1, c: g.st.roof, s: 18, k: 8 });
      g.finial(0, 4.25, -0.15, 2.4);
    } else if (k === 'pagoda') {
      g.pagoda(0, 3.2, -0.15, 1.9, 1.9, 0.55, 0.5);
      g.box(0, 3.5, -0.15, 1.25, 0.75, 1.25, g.W());
      for (const a of [0, 1.57]) {
        g.win(Math.sin(a) * 0.63, 3.75, -0.15 + Math.cos(a) * 0.63, a);
      }
      g.pagoda(0, 4.2, -0.15, 1.3, 1.3, 0.9, 0.42);
      g.pagoda(0, 1.9, -0.15, 1.9, 1.9, 0.3, 0.35);
    } else {
      g.crenel(0, 3.22, -0.15, 1.8, 1.8, 0.22, 0.1);
      g.roof(0, 3.2, -0.15, 1.45, 1.45, 1.0);
      g.tower(-0.55, -0.7, 0.34, 4.3, { cap: 0.9 });
    }
    for (const [x, y] of [
      [-0.45, 1.9],
      [0.45, 1.9],
      [-0.45, 2.6],
      [0.45, 2.6],
      [0, 2.25],
    ]) {
      g.win(x, y, 0.73, 0, 0.11, 0.26);
      g.win(0.88, y, -0.15 + x, 1.57, 0.11, 0.26);
    }
    g.door(0, 0.1, 1.66, 0, 0.72, 1.15);
    for (const s of [1, -1]) {
      g.banner(s * 0.72, 1.55, 1.67, 0.34, 0.85);
    }
    g.banner(0, 3.05, 0.76, 0.5, 1.0);
    g.at(1.68, 1.55, 0, (q) => q.banner(0, 0, 0, 0.34, 0.85), { ry: 1.57 });
    g.pole(0, 4.3, -0.15, 1.35, 0.9);
    if (k === 'gothic') {
      for (const s of [1, -1]) {
        g.cyl(s * 1.0, 1.75, 1.45, 0.12, 0.16, 0.16, { c: '#2a2a30', m: M.METAL }).ball(
          s * 1.0,
          1.98,
          1.45,
          0.12,
          0.22,
          0.12,
          { c: '#7dff50', m: M.GLOW, s: 7, k: 5 },
        );
      }
    }
    if (k === 'spike' || k === 'norse') {
      for (const s of [1, -1]) {
        g.at(s * 0.0, 1.48, 1.72, (q) => {
          if (s > 0) {
            q.ball(0, 0, 0, 0.18, 0.15, 0.2, { c: BONE });
            for (const e of [1, -1]) {
              q.cone([e * 0.1, 0.08, 0.05], [e * 0.3, 0.35, 0.25], 0.05, { c: BONE });
            }
          }
        });
      }
    }
  },
  wonder(g) {
    g.box(0, -0.8, 0, 4.8, 1.05, 4.8, { c: g.st.base, m: M.STONE });
    g.box(0, 0.25, 0, 4.0, 0.4, 4.0, g.W());
    g.box(0, 0.65, 0, 3.2, 0.4, 3.2, { c: g.st.base, m: M.STONE });
    g.box(0, 1.05, 0, 2.5, 0.5, 2.7, g.W());
    g.box(0, 1.55, 0, 2.6, 0.1, 2.8, g.T());
    for (const x of [1, -1]) {
      for (const z of [1, -1]) {
        g.tower(x * 2.0, z * 2.0, 0.34, 2.8, { cap: 0.9 });
      }
    }
    g.at(
      0,
      1.62,
      0.15,
      (k) =>
        biped(k, {
          ...REX,
          base: '#d9a63a',
          belly: '#e8c469',
          dark: '#9a6a1c',
          limb: '#c9962f',
          mottle: 0.2,
          amt: 0.5,
          eye: '#ff5a20',
          m: M.METAL,
          cell: 0.045,
          headCell: 0.024,
        }),
      { s: 2.35 },
    );
    for (let i = 0; i < 6; i++) {
      g.box(0, 0.0 + i * 0.17, 2.5 - i * 0.16, 1.0, 0.18, 0.3, { c: g.st.base, m: M.STONE });
    }
    for (const s of [1, -1]) {
      g.banner(s * 0.85, 1.5, 1.38, 0.4, 0.5);
      g.cyl(s * 1.2, 0.62, 1.75, 0.12, 0.2, 0.34, { c: '#3a3230', m: M.METAL });
      g.ball(s * 1.2, 1.1, 1.75, 0.15, 0.28, 0.15, { c: g.st.glow, m: M.GLOW, s: 7, k: 5 });
    }
  },
  scaffold(g) {
    for (const x of [-0.46, 0, 0.46]) {
      for (const z of [-0.46, 0.46]) {
        g.rod([x, -0.3, z], [x, 0.8, z], 0.014, { c: '#a9814d', s: 4 });
      }
    }
    for (const x of [-0.46, 0.46]) {
      g.rod([x, -0.3, 0], [x, 0.8, 0], 0.014, { c: '#a9814d', s: 4 });
    }
    for (const y of [0.25, 0.6]) {
      for (const z of [-0.46, 0.46]) {
        g.rod([-0.5, y, z], [0.5, y, z], 0.012, { c: '#a9814d', s: 4 });
      }
      for (const x of [-0.46, 0.46]) {
        g.rod([x, y, -0.5], [x, y, 0.5], 0.012, { c: '#a9814d', s: 4 });
      }
      g.box(0, y, 0.46, 0.96, 0.015, 0.09, { c: '#8a6236', m: M.WOOD });
      g.box(0.46, y, 0, 0.09, 0.015, 0.96, { c: '#8a6236', m: M.WOOD });
    }
    g.box(0, -0.3, 0, 0.98, 0.32, 0.98, { c: '#7d6a4c', m: M.THATCH });
  },
};

const cache = {};
export const BLD_MODELS = Object.keys(B);

export function buildingGeo(type, style) {
  const k = type + style;
  return (cache[k] ||= (() => {
    const g = new Kit(style);
    B[type](g);
    return g.build();
  })());
}
