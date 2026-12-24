// Membrane wings on a long fourth finger: grid across the span, flexing at the wrist
import type { Pin } from '../sculpt/sculpt.ts';
import { Sculpt } from '../sculpt/sculpt.ts';
import { A, M } from '../shape/channels.ts';
import { col, mix, shade } from '../shape/colour.ts';
import type { Geo } from '../shape/geo.ts';
import { smooth, spline } from '../shape/noise.ts';
import type { Colour, Flag, Vec } from '../shape/types.ts';
import type { Head } from './head.ts';
import { head } from './head.ts';
import type { HideOptions } from './hide.ts';
import { hide } from './hide.ts';
import type { Frame } from './pieces.ts';
import { horn, sheet } from './pieces.ts';

export function ptero(g: Geo, o: PteroLook): void {
  const s0 = o.s || 1;
  const sp = o.span || 1;
  g.at(
    0,
    0,
    0,
    (k) => {
      const S = new Sculpt({ bob: 0, sig: 0.03 });
      const nl = o.neck || 0.28;
      const pv = [A.NECK, 0, 0.05, 0.3, 0.5];
      const neck = S.rig(pv);
      const jaw = S.rig(null, pv);
      const sk: HideOptions = {
        base: o.base,
        belly: o.belly || '#cdb98f',
        dark: o.dark || shade(o.base, 0.45),
        limb: shade(o.base, 0.7),
        pat: 'mottle',
        amt: 0.7,
        mottle: 0.8,
      };
      S.chain(
        [
          [0, 0.0, -0.5, 0.045, 0.05],
          [0, 0.0, -0.26, 0.1, 0.1],
          [0, 0.02, 0.02, 0.14, 0.14],
          [0, 0.03, 0.24, 0.135, 0.145],
          [0, 0.06, 0.4, 0.08, 0.09],
        ],
        { k: 0.05, tag: 'body' },
      )
        .ell([0, -0.06, 0.16], [0.08, 0.1, 0.14], { k: 0.05 })
        .ell([0.1, 0.07, 0.2], [0.08, 0.07, 0.1], { k: 0.04 })
        .chain(
          [
            [0, 0.06, 0.34, 0.085, 0.095],
            [0, 0.13, 0.34 + nl * 0.5, 0.058, 0.066],
            [0, 0.17, 0.34 + nl, 0.052, 0.058],
          ],
          { k: 0.05, rig: neck, wa: [0.1, 1], tag: 'neck' },
        )
        .chain(
          [
            [0.06, -0.02, -0.38, 0.036, 0.045],
            [0.1, -0.06, -0.62, 0.022, 0.026],
            [0.12, -0.08, -0.8, 0.014, 0.014],
          ],
          { k: 0.03, tag: 'foot' },
        );
      for (const d of [-1, 0, 1]) {
        S.seg([0.12, -0.08, -0.8], [0.12 + d * 0.03, -0.09, -0.9], 0.01, 0.006, {
          k: 0.01,
          tag: 'foot',
        });
      }
      let W!: Frame;
      let H!: Head;
      const bk = o.beak || 0.5;
      const z = 0.34 + nl;
      if (o.headC) {
        sk.face = o.headC;
      }
      S.in(0.18, z, 0.12, 1, () => {
        const t = 0.15 + bk;
        H = head(S, neck, jaw, {
          line: 1,
          lw: 0.5,
          open: 0.7,
          k: 0.03,
          corner: 0.17,
          up: [
            [-0.03, 0.07, -0.032, 0.056],
            [0.06, 0.062, -0.036, 0.05],
            [0.16, 0.036, -0.038, 0.034],
            [0.15 + bk * 0.25, 0.023, -0.037, 0.027],
            [0.15 + bk * 0.5, 0.01, -0.036, 0.02],
            [0.15 + bk * 0.75, -0.001, -0.032, 0.015],
            [t, -0.012, -0.028, 0.008],
          ],
          low: [
            [-0.03, 0, -0.076, 0.048],
            [0.15, 0, -0.08, 0.03],
            [0.15 + bk * 0.25, 0, -0.078, 0.026],
            [0.15 + bk * 0.5, 0, -0.074, 0.021],
            [0.15 + bk * 0.75, 0, -0.065, 0.016],
            [0.15 + bk * 0.97, 0, -0.054, 0.012],
          ],
          eye: [0.028, 0.045, 0.015],
          nose: [0.004, 0.24, 0.007],
          beak: [0.15, '#d8bd80'],
        });
        W = H.W;
        if (o.crest) {
          S.def = { rig: neck, wa: 1, tag: 'head', c: o.crestC || '#c0452a' };
          S.chain(
            [
              [0, 0.05, 0.03, 0.02, 0.035],
              [0, 0.12, -0.12 * o.crest, 0.017, 0.045],
              [0, 0.2, -0.3 * o.crest, 0.012, 0.03],
              [0, 0.27, -0.46 * o.crest, 0.005, 0.008],
            ],
            { k: 0.014 },
          );
          S.def = {};
        }
      });
      S.rigs[jaw].a = [A.JAW, ...W(H.jaw), 0];
      sk.FI = H.paint;
      const P = hide(sk);
      const m = o.fur ? M.FUR : M.SCALE;
      S.mesh(k, [[0.4], [-0.25, 0.4], [-0.95, z - 0.08]], 0.0231, P, { m: M.SKIN });
      S.mesh(
        k,
        [[0.2], [-0.35, 0.8], [Math.min(z - 0.09, z - 0.55 * (o.crest || 0)), z + bk + 0.25]],
        0.0147,
        P,
        { m: M.SKIN },
      );
      H.deco(k, { a: pv }, { a: S.rigs[jaw].a, b: pv });
      const ci = col(o.wing);
      const ct = col(o.tip);
      const cd = shade(o.wing, 0.5);
      const wx = 0.62 * sp;
      // leading edge (arm, hand, long finger) and trailing edge, sampled across the span
      const lead = spline(
        [
          [0.1, 0.09, 0.2],
          [0.34, 0.15, 0.1],
          [wx, 0.13, 0.36],
          [wx + 0.3 * sp, 0.13, 0.32],
          [wx + 0.62 * sp, 0.09, 0.06],
          [wx + 0.92 * sp, 0.03, -0.42],
        ],
        4,
      );
      const trail = spline(
        [
          [0.07, 0.0, -0.46],
          [0.3, 0.03, -0.36],
          [wx * 0.95, 0.05, -0.24],
          [wx + 0.3 * sp, 0.06, -0.2],
          [wx + 0.6 * sp, 0.05, -0.3],
          [wx + 0.92 * sp, 0.028, -0.44],
        ],
        4,
      );
      const n = lead.length - 1;
      const wrist = 8;
      const M2 = 6;
      for (const [s, Wg, Tp] of [
        [1, A.WINGL, A.TIPL],
        [-1, A.WINGR, A.TIPR],
      ]) {
        const sh = [Wg, s * 0.11, 0.08, 0.16];
        const wr = [Tp, s * wx, 0.13, 0.34];
        const cell = (a: number, b: number): Vec => {
          const L = lead[a];
          const T = trail[a];
          const t = b / M2;
          const sc = Math.sin((a * Math.PI) / 2.5) * 0.035 * t * t;
          return [
            s * (L[0] + (T[0] - L[0]) * t),
            L[1] + (T[1] - L[1]) * t + Math.sin(t * Math.PI) * 0.055,
            L[2] + (T[2] - L[2]) * t + sc,
          ];
        };
        const halves: [number, number, Pin][] = [
          [0, wrist, { a: sh }],
          [wrist, n, { a: wr, b: sh }],
        ];
        for (const [i0, i1, an] of halves) {
          const Gd: Vec[][] = [];
          for (let i = i0; i <= i1; i++) {
            Gd.push(Array.from({ length: M2 + 1 }, (_, j) => cell(i, j)));
          }
          if (s < 0) {
            Gd.reverse();
          }
          sheet(k, Gd, () => ({
            m: M.CLOTH,
            ...an,
            cv: (a, b) => {
              const i = i0 + (s < 0 ? Gd.length - 1 - a : a);
              const u = i / n;
              const t = b / M2;
              let c = mix(mix(ci, ct, smooth(0.15, 1, u)), cd, smooth(0.35, 0.0, t) * 0.35);
              c = mix(c, shade(ct, 0.55), smooth(0.75, 1, t) * 0.7);
              return i % 2 ? c : shade(c, 0.72);
            },
          }));
        }
        const tb = (a: number, b: number, r0: number, r1: number, an: Pin): Geo =>
          k.tube(
            lead.slice(a, b + 1).map((p, i, q) => {
              const t = i / (q.length - 1);
              const r = r0 + (r1 - r0) * t;
              return [s * p[0], p[1], p[2], r, r];
            }),
            {
              s: 7,
              m,
              c: (_t, a2) => mix(shade(o.base, 0.75), o.base, 0.5 + 0.5 * Math.cos(a2)),
              ...an,
            },
          );
        tb(0, 4, 0.042, 0.032, { a: sh });
        tb(4, 8, 0.034, 0.024, { a: sh });
        tb(8, n, 0.024, 0.005, { a: wr, b: sh });
        k.ball(s * lead[4][0], lead[4][1], lead[4][2], 0.036, 0.034, 0.036, {
          c: o.base,
          m,
          a: sh,
        });
        k.ball(s * lead[8][0], lead[8][1], lead[8][2], 0.03, 0.03, 0.034, { c: o.base, m, a: sh });
        for (const d of [0, 0.035, 0.07]) {
          horn(
            k,
            [
              [lead[8][0] - d, lead[8][1], lead[8][2] + 0.01],
              [lead[8][0] - d + 0.02, lead[8][1] - 0.02, lead[8][2] + 0.08],
              [lead[8][0] - d + 0.02, lead[8][1] - 0.07, lead[8][2] + 0.1],
            ].map((p) => [s * p[0], p[1], p[2]]),
            0.012,
            { one: 1, c: '#2a1f16', n: 2, pin: { a: sh } },
          );
        }
      }
      o.dress?.(k, S, W, { a: pv });
    },
    { s: s0 },
  );
}

/** What a flyer looks like. */
export interface PteroLook {
  base: Colour;
  belly?: Colour;
  dark?: Colour;
  wing: Colour;
  /** Colour of the wing tips. */
  tip: Colour;
  headC?: Colour;
  crest?: number;
  crestC?: Colour;
  s?: number;
  span?: number;
  neck?: number;
  beak?: number;
  fur?: Flag;
  /** Puts a saddle on it. */
  dress?: (g: Geo, S: Sculpt, W: Frame, pin: Pin) => void;
}
