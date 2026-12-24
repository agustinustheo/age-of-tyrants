// Dinosaurs. Each species is a few plain blended shapes (see sculpt.js) wearing a painted skin, plus small
// teeth, claws and horns, and a rider's saddle cloth, all pinned to the finished skin.
// +Z is forward, the ground is y = 0, bipeds are drawn with the hip at about y = 1.
import { M, A, mix, shade, col } from './geo.js';
import { Sculpt, smooth, noise, spline } from './sculpt.js';
import { human, rider, STEEL, GOLD, BRONZE, LEATHER, WOOD, BONE, WHITE } from './people.js';

const HORN = '#3a3026';
const IVORY = '#e6dcc0';
const FLESH = '#b5525a';
const DEEP = '#3d1216';
const sides = [1, -1];
const BOB = 0.06;

// ---------------------------------------------------------------- hide
// The painter's palette. base: flank, dark: markings, back: along the spine, belly, limb, face: colours.
// pat: bands | spots | net | saddle | mottle. Called per vertex for the undercoat and then, with cav
// (how hollow the surface is), per texel of the painted skin.
const ridged = (x, y, z, p) => Math.pow(1 - Math.abs(2 * noise(x, y, z) - 1), p);

const hide = (o) => {
  const B = col(o.base);
  const Y = col(o.belly);
  const D = col(o.dark);
  const K = col(o.back || mix(o.base, o.dark, 0.45));
  const L = col(o.limb || shade(o.base, 0.72));
  const F = o.face && col(o.face);
  const fr = o.freq || 9;
  const am = o.amt ?? 0.85;
  const FL = col(FLESH);
  const DP = col(DEEP);
  const rough = o.mottle ?? 0.5;
  const sz = 1 / (o.size || 1);
  return (X, Yy, Z, nx, ny, nz, sk, ao, cav) => {
    const x = X * sz;
    const y = Yy * sz;
    const z = Z * sz;
    const a = noise(x * 2.6 + 7, y * 2.6, z * 2.6);
    const b = noise(x * 8, y * 8 + 3, z * 8);
    const f = noise(x * 23, y * 23, z * 23 + 5);
    const t = sk.tag;
    const head = t === 'head' || t === 'jaw';
    const foot = t === 'foot';
    const fine = cav !== undefined;
    const up = smooth(-0.5, 0.15, ny + (b - 0.5) * 0.5);
    // broad washes: dark back, warm flank, pale underside
    let c = mix(B, shade(B, 0.6), smooth(0.35, 0.8, a) * rough);
    c = mix(c, shade(B, 1.5), smooth(0.5, 0.8, b) * 0.3 * rough);
    c = mix(c, K, smooth(0.35, 0.95, ny + (b - 0.5) * 0.5) * 0.85);
    c = mix(
      c,
      Y,
      smooth(0.12, -0.6, ny + (b - 0.5) * 0.45 + (a - 0.5) * 0.3) * (foot ? 0.3 : 0.94),
    );
    if (t === 'neck' || t === 'jaw') {
      c = mix(c, Y, smooth(0.05, -0.45, ny) * 0.6);
    }
    // markings with ragged edges
    let q = 0;
    const rag = (b - 0.5) * 0.55 + (f - 0.5) * (fine ? 0.3 : 0.15);
    if (o.pat === 'bands') {
      const w = foot
        ? Math.sin(y * fr * 4 + b * 3)
        : Math.sin(z * fr * 1.35 + a * 4 + x * 2 - y * 3);
      q = smooth(0.1, 0.36, w + rag * 0.8 - 1.1 * smooth(0.45, -0.35, ny)) * up;
    } else if (o.pat === 'spots') {
      q = smooth(0.55, 0.63, noise(x * fr, y * fr + 9, z * fr) + rag * 0.16) * up;
    } else if (o.pat === 'net') {
      const w = ridged(x * fr * 0.6 + 2, y * fr * 0.6, z * fr * 0.6, 1);
      q = (1 - smooth(0.62, 0.82, w + rag * 0.3)) * up * 0.8;
    } else if (o.pat === 'saddle') {
      q = smooth(0.0, 0.55, ny + rag * 0.9);
    } else {
      q = smooth(0.5, 0.8, b + rag * 0.3) * 0.7 * up;
    }
    c = mix(c, D, q * am * (head ? 0.55 : foot ? 0.55 : 1));
    if (foot) {
      c = mix(c, L, 0.62);
    }
    if (F && head) {
      c = mix(
        c,
        mix(F, shade(F, 0.6), b),
        0.85 * (o.faceAt ? smooth(o.faceAt - 0.08, o.faceAt + 0.08, Z + (b - 0.5) * 0.1) : 1),
      );
    }
    if (fine) {
      // brushwork, kept quiet: a little speckle, soft folds at the joints, then gentle light and shade
      const m = noise(x * 60, y * 60, z * 60);
      const g = noise(x * 95 + 9, y * 95, z * 95);
      c = mix(c, shade(c, 0.62), smooth(0.42, 0.2, m) * 0.3);
      c = mix(c, shade(c, 1.45), smooth(0.62, 0.85, g) * 0.22);
      const h = foot
        ? ridged(x * 3, y * 30, z * 3 + b, 5)
        : t === 'neck' || t === 'tail'
          ? ridged(x * 2, y * 3 + b * 0.6, z * 19 + y * 7, 5)
          : ridged(x * 3, y * 4 + z * 2, z * 13 + y * 7 + b, 6);
      if (!head) {
        c = mix(c, shade(c, 0.55), h * 0.3);
      }
      c =
        cav > 0
          ? mix(c, shade(c, 0.4), Math.min(1, cav * (head && o.FI?.calm ? 0.2 : 0.9)))
          : mix(c, shade(c, 1.5), Math.min(0.7, -cav * 0.8));
      const l = (c[0] + c[1] + c[2]) / 3;
      c = c.map((v) => Math.max(0, l + (v - l) * 1.12) * (1.18 + 0.22 * ny));
    }
    if (o.FI && head) {
      c = o.FI(c, X, Yy, Z, nx, ny, t);
    }
    if (fine && sk.cw > 0.01) {
      const h = shade(
        sk.c,
        (0.72 + 0.5 * noise(x * 30, y * 9, z * 30)) *
          (cav > 0 ? 1 - Math.min(0.7, cav * 0.8) : 1 + Math.min(0.4, -cav * 0.5)),
      );
      c = mix(c, h, Math.min(1, sk.cw));
    }
    return c;
  };
};

// ---------------------------------------------------------------- pieces pinned to the skin
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const unit = (v) => {
  const l = Math.hypot(...v) || 1;
  return v.map((q) => q / l);
};
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const flipX = (p) => [-p[0], p[1], p[2]];

// curved horn, claw or tooth through points [x,y,z], tapering to a tip; both sides if x is not 0
const horn = (g, pts, r, o = {}) => {
  for (const s of o.one || (Math.abs(pts[0][0]) < 1e-6 && pts.every((p) => Math.abs(p[0]) < 1e-6))
    ? [1]
    : sides) {
    const P = spline(
      pts.map((p, i) => {
        const t = i / (pts.length - 1);
        const k = r * Math.pow(1 - t, o.pow ?? 0.75) + 0.002;
        return [s * p[0], p[1], p[2], k, k * (o.flat || 1)];
      }),
      o.n || 3,
    );
    const pin = typeof o.pin === 'function' ? o.pin(s) : o.pin;
    g.tube(P, {
      s: o.s || 6,
      c: o.tip ? (t) => mix(o.c || IVORY, o.tip, smooth(0.35, 1, t)) : o.c || IVORY,
      m: o.m ?? M.PLAIN,
      ...(o.ring
        ? { c: (t, a, i) => shade(mix(o.c, o.tip || o.c, smooth(0.3, 1, t)), i % 2 ? 0.82 : 1.06) }
        : {}),
      ...pin,
    });
  }
};

// smooth-shaded two-sided grid of points; opt(i,j) gives options for the cell
const sheet = (g, G, opt, W) => {
  const n = G.length;
  const m = G[0].length;
  const N = G.map((r, i) =>
    r.map((p, j) => {
      const a = G[Math.max(0, i - 1)][j];
      const b = G[Math.min(n - 1, i + 1)][j];
      const c = G[i][Math.max(0, j - 1)];
      const d = G[i][Math.min(m - 1, j + 1)];
      return unit(cross(add(b, a, -1), add(d, c, -1)));
    }),
  );
  for (let i = 0; i < n - 1; i++) {
    for (let j = 0; j < m - 1; j++) {
      const id = [
        [i, j],
        [i + 1, j],
        [i + 1, j + 1],
        [i, j + 1],
      ];
      const P = id.map(([a, b]) => G[a][b]);
      const Q = id.map(([a, b]) => N[a][b]);
      const o = opt(i, j);
      const w = W && id.map(([a, b]) => W(a, b));
      const c = typeof o.cv === 'function' ? id.map(([a, b]) => col(o.cv(a, b))) : o.c;
      g.face(P, { ...o, c, w }, Q);
      const R = (k) => k && [...k].reverse();
      g.face(
        R(P),
        { ...o, c: Array.isArray(c) && Array.isArray(c[0]) ? R(c) : c, w: R(w) },
        R(Q).map((v) => v.map((q) => -q)),
      );
    }
  }
};

// a strap or metal ring hugging the body in the plane through o with axis T
const band = (g, S, o, T, w, opt = {}) => {
  T = unit(T);
  const U = unit(cross(T, [1, 0, 0]));
  const n = opt.n || 18;
  const rows = [-0.5, 0.5].map((k) => {
    const c = add(o, T, k * w);
    const R = [];
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * 6.2832;
      const d = [Math.sin(a), U[1] * Math.cos(a), U[2] * Math.cos(a)];
      const p = S.ray(c, d, S.core) || add(c, d, 0.1);
      const of = opt.off ?? 0.012;
      R.push(add(p, d, d[1] > -0.1 ? of : Math.min(of, 0.016)));
    }
    return R;
  });
  const pin = opt.pin || S.pin(rows[0][0]);
  sheet(g, rows, () => ({ c: opt.c || LEATHER, m: opt.m ?? M.PLAIN, team: opt.team, ...pin }));
  if (opt.tassel) {
    for (let i = -6; i <= 6; i++) {
      const a = Math.PI + i * 0.2;
      const d = [Math.sin(a), U[1] * Math.cos(a), U[2] * Math.cos(a)];
      const q = S.ray(o, d, S.core);
      if (q) {
        const p = add(q, d, 0.02);
        g.cone(p, [p[0] * 1.03, p[1] - 0.11, p[2] + 0.02], 0.02, {
          team: 1,
          c: WHITE,
          m: M.CLOTH,
          ...pin,
        });
      }
    }
  }
  if (opt.studs) {
    for (let i = 0; i < n; i += 2) {
      const p = add(rows[0][i], rows[1][i]).map((v) => v / 2);
      g.ball(...p, 0.018, 0.018, 0.018, { c: GOLD, m: M.METAL, s: 5, k: 4, ...pin });
    }
  }
};

// cloth or armour laid over the back and hanging down the flanks
const drape = (g, S, o) => {
  const N = o.nz || 7;
  const K = o.n || 9;
  const R = o.drop ? 4 : 0;
  const off = o.off ?? 0.02;
  const end = o.arc ?? 1.9;
  const G = [];
  for (let i = 0; i <= N; i++) {
    const t = i / N;
    const z = o.z0 + (o.z1 - o.z0) * t;
    const row = [];
    const yc = typeof o.y === 'function' ? o.y(z) : o.y;
    let mx = 0;
    for (let j = 0; j <= K; j++) {
      const a = (end * j) / K;
      const d = [Math.sin(a), Math.cos(a), 0];
      let p = S.ray([0, yc, z], d) || [d[0] * 0.1, yc + d[1] * 0.1, z];
      p = add(
        p,
        d,
        off + smooth(0.8, 1.5, a) * 0.035 + (o.puff ? Math.sin(t * Math.PI) * o.puff : 0),
      );
      if (o.swing && a > 0.7) {
        p[0] +=
          smooth(0.7, 1.25, a) *
          Math.max(
            0,
            Math.max(...o.swing.map((q) => S.side(p[1] - Math.abs(q) * 0.2, z + q))) +
              off +
              0.035 -
              p[0],
          );
      }
      if (a > 1.2) {
        p[0] = Math.max(p[0], mx);
      }
      mx = Math.max(mx, p[0]);
      row.push(p);
    }
    const e = row[K];
    const dl = (o.drop || 0) * (1 - (o.cut ?? 0.3) * Math.pow(Math.abs(t * 2 - 1), 2.2));
    for (let r = 1; r <= R; r++) {
      const y = e[1] - (dl * r) / R;
      mx = Math.max(
        mx + 0.006,
        ...(o.swing || [-0.08, 0, 0.08]).map(
          (q) => S.side(y - Math.abs(q) * 0.2, z + q) + off + 0.04,
        ),
      );
      row.push([
        mx + ((Math.sin(i * 2.1) * 0.012 * r) / R) * (o.fold ?? 1),
        y,
        e[2] + Math.cos(i * 1.7) * 0.008,
      ]);
    }
    G.push(row);
  }
  g.mark('cloth');
  const J = K + R;
  for (const s of sides) {
    sheet(
      g,
      G.map((r) => r.map((p) => (s > 0 ? p : flipX(p)))),
      (i, j) => {
        const edge = o.trim && (j === J - 1 || i === 0 || i === N - 1);
        return edge
          ? { c: o.trim, m: o.trimM ?? M.METAL, bob: S.bob }
          : { c: o.c || WHITE, team: o.team ? 1 : 0, m: o.m ?? M.CLOTH, bob: S.bob };
      },
    );
  }
  g.mark('');
  return G;
};

// a small eye set into the skin under the brow, at height y and depth z of the head frame
const eyes = (g, S, W, [y, z], r, pin, c = '#d9971f') => {
  const o = W([0, y, z]);
  const q = S.ray(o, [1, 0, 0]);
  if (!q) {
    return;
  }
  r *= W.s;
  for (const s of sides) {
    const X = q[0] - r * 0.42;
    g.ball(s * X, o[1], o[2], r, r * 0.86, r * 1.12, {
      c: (v) => mix(c, '#120a05', smooth(0.5, 0.82, Math.hypot(v[1], v[2]) / r)),
      s: 12,
      k: 8,
      ...pin,
    });
    g.ball(s * (X + r * 0.72), o[1], o[2] + r * 0.12, r * 0.3, r * 0.52, r * 0.24, {
      c: '#050302',
      s: 7,
      k: 5,
      ...pin,
    });
  }
};

// tooth row along [x,y,z] points in the head frame; dir -1 hangs down
const teeth = (g, W, pts, n, len, dir, r, pin, c = IVORY) => {
  const P = spline(pts, 6);
  const at = (t) => {
    const q = t * (P.length - 1);
    const i = Math.min(P.length - 2, Math.floor(q));
    const f = q - i;
    return P[i].map((v, k) => v + (P[i + 1][k] - v) * f);
  };
  for (let i = 0; i < n; i++) {
    const p = at((i + 0.5) / n);
    const l = len * (0.72 + 0.5 * Math.abs(Math.sin(i * 2.3 + 1)));
    for (const s of sides) {
      const a = W([p[0], p[1] - dir * l * 0.15, p[2]]);
      const b = W([p[0] * 0.99, p[1] + dir * l, p[2] - l * 0.22]);
      const k = r * (W.s || 1);
      a[0] *= s;
      b[0] *= s;
      g.tube(
        [
          [...a, k, k],
          [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2 + l * 0.1, k * 0.72, k * 0.72],
          [...b, 0.002, 0.002],
        ],
        { s: 4, c: (t) => mix(shade(c, 0.78), c, t), ...pin },
      );
    }
  }
};

// ---------------------------------------------------------------- heads
// Every head is two plain wedges, a skull and a lower jaw, drawn as stations along the muzzle in a frame whose
// origin is the skull joint and +z the nose. up: [z, top, lip, half width], low: [z, lip, chin, half width].
// eye: [y, z, r], nose: [y, z, r], teeth: [first z, count, length]; line: the mouth is shut and only painted on;
// beak: [z, colour]. Lips, nostrils, eye sockets and the inside of the mouth are paint.
const at1 = (L, z, k) => {
  if (z <= L[0][0]) {
    return L[0][k];
  }
  for (let i = 1; i < L.length; i++) {
    if (z <= L[i][0]) {
      const t = (z - L[i - 1][0]) / (L[i][0] - L[i - 1][0]);
      return L[i - 1][k] + (L[i][k] - L[i - 1][k]) * t;
    }
  }
  return L[L.length - 1][k];
};

const head = (S, N, J, h, o = {}) => {
  const F = { ...S.frame };
  const W = (p) => {
    const old = S.frame;
    S.frame = F;
    const q = S.w(p);
    S.frame = old;
    return q;
  };
  const low = h.line
    ? h.low.map((q) => [
        q[0],
        at1(h.up, q[0], 2) + 0.012,
        q[2],
        Math.max(q[3], at1(h.up, q[0], 3) * 0.86),
      ])
    : h.low;
  const [b0] = h.up;
  const up = [
    [b0[0] - b0[3] * 0.55, b0[1] - (b0[1] - b0[2]) * 0.28, b0[2] - 0.01, b0[3] * 0.78],
    ...h.up,
  ];
  const st = (L) => L.map(([z, a, b, w]) => [0, (a + b) / 2, z, w, (a - b) / 2]);
  W.s = F.s;
  S.def = { rig: N, wa: 1, tag: 'head' };
  S.ell(
    [0, (b0[2] + low[0][2]) / 2 + 0.01, b0[0] - 0.01],
    [b0[3] * 0.8, (b0[2] - low[0][2]) * 0.62 + 0.02, b0[3] * 0.85],
    { k: 0.1 },
  ).chain(st(up), { k: h.k || 0.06, sq: 1, n: 5 });
  if (h.brow) {
    S.chain(
      h.brow.map(([x, y, z, q]) => [x, y, z, q, q * 0.8]),
      { k: h.brow[0][3] * 1.6 },
    );
  }
  h.more?.(S);
  S.soft = !!h.line;
  S.def = h.line ? { rig: N, wa: 1, tag: 'head' } : { rig: J, wa: 1, wb: 1, tag: 'jaw' };
  S.chain(st(low), { k: h.line ? 0.06 : 0.012, sq: 1, n: 5 });
  S.def = {};
  const [ey, ez, er] = h.eye;
  const nz = h.nose;
  const z1 = up[up.length - 1][0];
  const zc = h.corner ?? ez - er;
  const lip = (z) => at1(up, z, 2) - 0.004;
  const dk = col('#140b08');
  const bk = h.beak && [h.beak[0], col(o.beak || h.beak[1])];
  const fl = col(FLESH);
  const dp = col(DEEP);
  const paint = (c, X, Y, Z, nx, ny, tag) => {
    const x = Math.abs(X) / F.s;
    const y = ((Y - F.y) * F.c + (Z - F.z) * F.q) / F.s;
    const z = ((Z - F.z) * F.c - (Y - F.y) * F.q) / F.s;
    if (bk) {
      c = mix(c, bk[1], smooth(bk[0] - 0.02, bk[0] + 0.02, z + (y - lip(z)) * 0.25));
    }
    if (
      !h.line &&
      z > zc - 0.03 &&
      x < at1(tag === 'jaw' ? low : up, z, 3) * (tag === 'jaw' ? 0.95 : 0.9) &&
      (tag === 'jaw' ? ny > 0.05 && y > at1(low, z, 1) - 0.022 : ny < -0.4)
    ) {
      return mix(dp, fl, smooth(zc, zc + (z1 - zc) * 0.55, z));
    }
    const side = smooth(0.15, 0.45, Math.abs(nx));
    c = mix(
      c,
      shade(c, 0.2),
      smooth(2.3, 1.1, Math.hypot((y - ey) * 1.25, (z - ez) * 0.85) / er) * 0.85 * side,
    );
    c = mix(
      c,
      dk,
      smooth(1.15, 0.6, Math.hypot((y - nz[0]) * 1.5, z - nz[1]) / nz[2]) * 0.9 * side,
    );
    if (h.line && z > zc) {
      c = mix(
        c,
        dk,
        smooth(0.0095, 0.002, Math.abs(y - ly(z)) / (h.lw || 1)) *
          0.6 *
          smooth(zc, zc + (z1 - zc) * 0.25, z),
      );
    }
    return c;
  };
  // a shut mouth is one skin with a painted line; what lies below the line in front of the corner still swings open
  const ly = (z) => {
    const t = smooth(zc + (z1 - zc) * 0.6, zc, z);
    return lip(z) + t * t * (z1 - zc) * 0.09;
  };
  const pv = W([0, ly(zc), zc]);
  const gape = (m) => [A.JAW, ...pv, m * (h.open || 1.2)];
  const loc = (Y, Z) => [
    ((Y - F.y) * F.c + (Z - F.z) * F.q) / F.s,
    ((Z - F.z) * F.c - (Y - F.y) * F.q) / F.s,
  ];
  if (h.line) {
    S.lip = {
      side: (Y, Z) => {
        const [y, z] = loc(Y, Z);
        return y - ly(z);
      },
      open: (Y, Z) => loc(Y, Z)[1] > zc,
      joint: (Y, Z) => {
        const [y, z] = loc(Y, Z);
        const v = y - ly(z);
        const m =
          z > zc ? +(v <= 0) : smooth(zc - (z1 - zc) * 0.5, zc, z) * smooth(0.006, -0.012, v);
        return m > 0.01 ? gape(m) : null;
      },
    };
  }
  // roof and floor of that mouth
  const mouth = (g, n) => {
    const R = [];
    for (let i = 0; i <= 30; i++) {
      const z = zc + ((z1 + 0.04 - zc) * i) / 30;
      const q = S.ray(W([0, ly(z), z]), [1, 0, 0]);
      if (!q) {
        if (R.length) {
          break;
        }
        continue;
      }
      const x = q[0] * 0.96;
      R.push(
        [-1, -0.5, 0, 0.5, 1].map((k) => {
          const p = W([0, ly(z), z]);
          return [x * k, p[1], p[2]];
        }),
      );
    }
    if (R.length > 6) {
      R.length -= 2;
    }
    if (R.length < 2) {
      return;
    }
    const cv = (i, j) =>
      mix(dp, fl, smooth(0, R.length * 0.8, i) * (j === 0 || j === 4 ? 0.15 : 0.5));
    for (const [d, pin] of [
      [0.004, n],
      [-0.004, { ...n, a: gape(1), b: n.a }],
    ]) {
      sheet(
        g,
        R.map((r) => r.map((p) => [p[0], p[1] + d, p[2]])),
        () => ({ m: M.PLAIN, cv, ...pin }),
      );
    }
  };
  paint.calm = !!h.line;
  return {
    W,
    paint,
    jaw: [0, (low[0][1] + low[0][2]) / 2 + 0.02, low[0][0]],
    deco(g, n, j) {
      eyes(g, S, W, [ey, ez], er, n, o.eye || h.eyeC);
      if (h.line) {
        mouth(g, n);
      }
      if (!h.teeth) {
        return;
      }
      const [z0, cnt, len, wide] = h.teeth;
      const row = (L, k, d) => {
        const e = L[L.length - 1];
        const p = L.filter((q) => q[0] > z0 + 0.03 && q !== e).map((q) => [
          q[3] * 0.84,
          q[k] + d,
          q[0],
        ]);
        return [
          [at1(L, z0, 3) * 0.84, at1(L, z0, k) + d, z0],
          ...p,
          [e[3] * 0.74, e[k] + d, e[0]],
          [e[3] * 0.22, e[k] + d, e[0] + Math.min(e[3], Math.abs(e[1] - e[2]) / 2) * 0.62],
        ];
      };
      const rr = wide || len * 0.24;
      teeth(g, W, row(up, 2, 0.008), cnt, len, -1, rr, n);
      teeth(g, W, row(low, 1, -0.008), cnt - 1, len * 0.8, 1, rr * 0.9, j);
    },
  };
};

const HEAD = {
  raptor: {
    up: [
      [-0.07, 0.098, -0.03, 0.08],
      [0.05, 0.116, -0.03, 0.08],
      [0.16, 0.1, -0.026, 0.06],
      [0.29, 0.078, -0.022, 0.047],
      [0.4, 0.045, -0.02, 0.034],
    ],
    low: [
      [-0.06, -0.03, -0.112, 0.07],
      [0.1, -0.046, -0.112, 0.056],
      [0.26, -0.054, -0.104, 0.042],
      [0.385, -0.06, -0.098, 0.028],
    ],
    brow: [
      [0.058, 0.108, -0.02, 0.012],
      [0.072, 0.112, 0.06, 0.014],
      [0.046, 0.094, 0.16, 0.008],
    ],
    eye: [0.07, 0.065, 0.02],
    nose: [0.046, 0.37, 0.011],
    teeth: [0.12, 15, 0.026],
  },
  allo: {
    up: [
      [-0.09, 0.145, -0.045, 0.105],
      [0.05, 0.168, -0.045, 0.1],
      [0.2, 0.15, -0.042, 0.078],
      [0.36, 0.125, -0.038, 0.064],
      [0.49, 0.075, -0.034, 0.046],
    ],
    low: [
      [-0.08, -0.045, -0.165, 0.092],
      [0.1, -0.068, -0.168, 0.074],
      [0.3, -0.084, -0.158, 0.056],
      [0.475, -0.098, -0.152, 0.038],
    ],
    brow: [
      [0.075, 0.155, -0.02, 0.016],
      [0.09, 0.172, 0.07, 0.024],
      [0.055, 0.15, 0.19, 0.012],
    ],
    eye: [0.108, 0.07, 0.023],
    nose: [0.072, 0.455, 0.014],
    teeth: [0.12, 15, 0.038],
  },
  rex: {
    up: [
      [-0.12, 0.165, -0.05, 0.142],
      [0.03, 0.19, -0.054, 0.132],
      [0.2, 0.172, -0.052, 0.1],
      [0.4, 0.145, -0.048, 0.084],
      [0.55, 0.098, -0.044, 0.064],
    ],
    low: [
      [-0.11, -0.05, -0.222, 0.13],
      [0.08, -0.076, -0.236, 0.106],
      [0.3, -0.096, -0.222, 0.084],
      [0.525, -0.112, -0.2, 0.06],
    ],
    brow: [
      [0.098, 0.175, -0.04, 0.018],
      [0.116, 0.186, 0.05, 0.025],
      [0.072, 0.166, 0.19, 0.013],
    ],
    eye: [0.12, 0.055, 0.021],
    nose: [0.09, 0.51, 0.015],
    teeth: [0.15, 15, 0.04, 0.0095],
    k: 0.07,
  },
  spino: {
    up: [
      [-0.09, 0.125, -0.035, 0.1],
      [0.05, 0.14, -0.04, 0.094],
      [0.2, 0.095, -0.036, 0.064],
      [0.4, 0.06, -0.032, 0.047],
      [0.58, 0.042, -0.032, 0.041],
      [0.7, 0.036, -0.046, 0.05],
      [0.77, 0.012, -0.044, 0.034],
    ],
    low: [
      [-0.08, -0.035, -0.135, 0.086],
      [0.12, -0.056, -0.135, 0.066],
      [0.36, -0.068, -0.12, 0.044],
      [0.58, -0.076, -0.118, 0.037],
      [0.735, -0.086, -0.134, 0.044],
    ],
    brow: [
      [0.065, 0.13, -0.03, 0.013],
      [0.08, 0.134, 0.055, 0.016],
      [0.05, 0.1, 0.17, 0.009],
    ],
    eye: [0.09, 0.06, 0.021],
    nose: [0.045, 0.4, 0.012],
    teeth: [0.14, 20, 0.034, 0.0075],
    more: (S) =>
      S.chain(
        [
          [0, 0.12, 0.02, 0.012, 0.03],
          [0, 0.155, 0.08, 0.013, 0.038],
          [0, 0.115, 0.18, 0.01, 0.024],
        ],
        { k: 0.014, c: '#a5362a' },
      ),
  },
  ostrich: {
    up: [
      [-0.05, 0.094, -0.02, 0.07],
      [0.04, 0.1, -0.022, 0.068],
      [0.15, 0.062, -0.022, 0.046],
      [0.27, 0.024, -0.022, 0.031],
      [0.36, -0.002, -0.024, 0.017],
    ],
    low: [
      [-0.05, -0.02, -0.066, 0.05],
      [0.13, -0.024, -0.064, 0.04],
      [0.27, -0.024, -0.052, 0.026],
      [0.35, -0.025, -0.044, 0.014],
    ],
    brow: [
      [0.05, 0.09, -0.02, 0.009],
      [0.062, 0.092, 0.05, 0.01],
      [0.04, 0.07, 0.13, 0.006],
    ],
    eye: [0.052, 0.05, 0.022],
    nose: [0.018, 0.27, 0.009],
    line: 1,
    beak: [0.24, '#4b4032'],
    corner: 0.23,
  },
  dryo: {
    up: [
      [-0.06, 0.1, -0.024, 0.078],
      [0.04, 0.112, -0.028, 0.078],
      [0.14, 0.08, -0.032, 0.06],
      [0.24, 0.038, -0.036, 0.044],
      [0.31, 0.002, -0.042, 0.028],
    ],
    low: [
      [-0.05, -0.024, -0.09, 0.062],
      [0.12, -0.032, -0.09, 0.05],
      [0.23, -0.038, -0.08, 0.036],
      [0.29, -0.042, -0.07, 0.024],
    ],
    brow: [
      [0.056, 0.1, -0.02, 0.01],
      [0.07, 0.103, 0.05, 0.012],
      [0.045, 0.08, 0.14, 0.007],
    ],
    eye: [0.062, 0.05, 0.021],
    nose: [0.022, 0.27, 0.01],
    line: 1,
    beak: [0.23, '#4a3f2e'],
    corner: 0.2,
  },
  trike: {
    up: [
      [-0.06, 0.16, -0.11, 0.17],
      [0.09, 0.15, -0.118, 0.155],
      [0.25, 0.1, -0.128, 0.118],
      [0.39, 0.045, -0.14, 0.082],
      [0.49, -0.015, -0.16, 0.054],
      [0.555, -0.09, -0.2, 0.028],
    ],
    low: [
      [-0.05, -0.11, -0.225, 0.13],
      [0.18, -0.125, -0.235, 0.096],
      [0.36, -0.142, -0.23, 0.062],
      [0.47, -0.165, -0.222, 0.036],
    ],
    brow: [
      [0.11, 0.135, -0.03, 0.022],
      [0.132, 0.13, 0.1, 0.03],
      [0.09, 0.1, 0.22, 0.016],
    ],
    eye: [0.05, 0.14, 0.021],
    nose: [-0.045, 0.415, 0.019],
    line: 1,
    beak: [0.44, '#b5a27c'],
    corner: 0.37,
    k: 0.07,
  },
  proto: {
    up: [
      [-0.05, 0.11, -0.062, 0.112],
      [0.07, 0.11, -0.068, 0.1],
      [0.17, 0.08, -0.08, 0.072],
      [0.26, 0.03, -0.1, 0.044],
      [0.315, -0.045, -0.135, 0.022],
    ],
    low: [
      [-0.04, -0.062, -0.14, 0.085],
      [0.12, -0.072, -0.145, 0.062],
      [0.25, -0.1, -0.145, 0.032],
    ],
    brow: [
      [0.074, 0.1, -0.02, 0.013],
      [0.088, 0.096, 0.06, 0.017],
      [0.06, 0.075, 0.15, 0.009],
    ],
    eye: [0.04, 0.075, 0.02],
    nose: [-0.012, 0.225, 0.012],
    line: 1,
    beak: [0.215, '#5d4f38'],
    corner: 0.205,
  },
  stego: {
    up: [
      [-0.07, 0.072, -0.022, 0.066],
      [0.05, 0.076, -0.026, 0.06],
      [0.16, 0.048, -0.03, 0.044],
      [0.25, 0.016, -0.036, 0.031],
      [0.31, -0.012, -0.042, 0.019],
    ],
    low: [
      [-0.05, -0.022, -0.078, 0.052],
      [0.12, -0.029, -0.078, 0.042],
      [0.23, -0.036, -0.074, 0.028],
      [0.29, -0.042, -0.066, 0.016],
    ],
    brow: [
      [0.045, 0.068, -0.01, 0.009],
      [0.056, 0.066, 0.055, 0.011],
      [0.036, 0.048, 0.13, 0.006],
    ],
    eye: [0.034, 0.055, 0.0165],
    nose: [0.0, 0.27, 0.009],
    line: 1,
    beak: [0.235, '#4a3d2a'],
    corner: 0.2,
  },
  ankylo: {
    up: [
      [-0.07, 0.125, -0.05, 0.19],
      [0.07, 0.125, -0.054, 0.168],
      [0.19, 0.092, -0.06, 0.128],
      [0.3, 0.045, -0.066, 0.09],
      [0.37, 0.0, -0.074, 0.055],
    ],
    low: [
      [-0.05, -0.05, -0.13, 0.155],
      [0.15, -0.058, -0.13, 0.112],
      [0.29, -0.068, -0.122, 0.068],
      [0.35, -0.076, -0.11, 0.042],
    ],
    brow: [
      [0.13, 0.11, -0.01, 0.02],
      [0.145, 0.1, 0.1, 0.022],
      [0.1, 0.08, 0.2, 0.012],
    ],
    eye: [0.04, 0.12, 0.02],
    nose: [0.0, 0.335, 0.014],
    line: 1,
    beak: [0.3, '#3f382a'],
    corner: 0.255,
    k: 0.07,
  },
  brachio: {
    up: [
      [-0.07, 0.12, -0.025, 0.105],
      [0.05, 0.165, -0.032, 0.1],
      [0.15, 0.13, -0.036, 0.092],
      [0.26, 0.058, -0.036, 0.084],
      [0.34, 0.02, -0.036, 0.06],
    ],
    low: [
      [-0.05, -0.028, -0.125, 0.085],
      [0.13, -0.056, -0.13, 0.08],
      [0.325, -0.08, -0.122, 0.064],
    ],
    brow: [
      [0.074, 0.1, -0.01, 0.012],
      [0.088, 0.1, 0.06, 0.015],
      [0.07, 0.07, 0.16, 0.009],
    ],
    eye: [0.062, 0.06, 0.021],
    nose: [0.125, 0.14, 0.016],
    line: 1,
    corner: 0.21,
    k: 0.06,
  },
  croc: {
    up: [
      [-0.07, 0.09, -0.03, 0.138],
      [0.07, 0.082, -0.034, 0.115],
      [0.27, 0.05, -0.034, 0.078],
      [0.47, 0.036, -0.032, 0.06],
      [0.65, 0.04, -0.036, 0.068],
      [0.73, 0.02, -0.032, 0.044],
    ],
    low: [
      [-0.07, -0.03, -0.125, 0.122],
      [0.15, -0.05, -0.115, 0.088],
      [0.41, -0.062, -0.105, 0.058],
      [0.65, -0.068, -0.108, 0.05],
    ],
    eye: [0.082, 0.072, 0.019],
    nose: [0.036, 0.69, 0.011],
    teeth: [0.12, 18, 0.034, 0.0085],
    more: (S) =>
      S.ell([0.062, 0.09, 0.05], [0.036, 0.036, 0.05], { k: 0.022 }).ell(
        [0.022, 0.036, 0.69],
        [0.026, 0.016, 0.03],
        { k: 0.015 },
      ),
  },
  plesio: {
    up: [
      [-0.06, 0.08, -0.022, 0.08],
      [0.05, 0.086, -0.025, 0.074],
      [0.18, 0.052, -0.024, 0.054],
      [0.32, 0.018, -0.022, 0.034],
    ],
    low: [
      [-0.05, -0.024, -0.084, 0.068],
      [0.13, -0.04, -0.086, 0.052],
      [0.3, -0.056, -0.084, 0.03],
    ],
    brow: [
      [0.05, 0.074, -0.01, 0.01],
      [0.062, 0.074, 0.05, 0.011],
      [0.04, 0.054, 0.13, 0.006],
    ],
    eye: [0.042, 0.055, 0.018],
    nose: [0.028, 0.24, 0.008],
    teeth: [0.1, 12, 0.026],
  },
};

HEAD.pachy = { ...HEAD.dryo, brow: null, dome: 1 };

const crown = (S, c) =>
  S.ell([0, 0.125, -0.005], [0.098, 0.105, 0.118], {
    k: 0.03,
    c,
    tag: 'dome',
    rig: S.def.rig,
    wa: 1,
  });

// ---------------------------------------------------------------- two-legged dinosaurs
// girth, deep: body size; leg, arm: limb thickness and length; neck: spine points [y,z,rx,ry]
export function biped(g, o) {
  const G = o.girth || 1;
  const L = o.leg || 1;
  const Ar = o.arm ?? 1;
  const S = new Sculpt({ bob: BOB });
  const nk = o.neck;
  const T = o.tail || 1;
  const bz = o.barrel || 1;
  const tail = S.rig([A.TAIL, 0, 1.02, -0.36]);
  const neck = S.rig([A.NECK, 0, nk[0][0], nk[0][1]]);
  const leg = S.rig([A.SHINL, 0.19 * G, 0.63, 0.13], [A.LEGL, 0.15 * G, 1, -0.08], true);
  S.rigs[leg].leg = 1;
  const arm = S.rig([A.ARMB, 0.14 * G, 0.95, 0.42]);
  // trunk: hips, ribs, keel of the chest
  S.chain(
    [
      [0, 1.04, -0.4, 0.115 * G, 0.15 * G],
      [0, 1.03, -0.18, 0.16 * G, 0.225 * G],
      [0, 1, 0.08, 0.19 * G * bz, 0.262 * G * bz],
      [0, 0.99, 0.32, 0.182 * G * bz, 0.25 * G * bz],
      [0, 1.03, 0.54, 0.125 * G, 0.17 * G],
    ],
    { k: 0.06, tag: 'body' },
  )
    .ell([0, 0.84 - (G - 1) * 0.16, 0.4], [0.1 * G, 0.11 * G, 0.15], { k: 0.08 })
    .ell([0.1 * G, 1.1, -0.14], [0.085 * G, 0.13 * G, 0.2], { k: 0.07 })
    .ell([0.115 * G, 1.0, 0.4], [0.075 * G, 0.14 * G, 0.13], { k: 0.06 });
  S.chain(
    [
      [0, 1.04, -0.32, 0.125 * G, 0.16 * G],
      [0, 1.03, -0.7, 0.088 * G, 0.112 * G],
      [0, 1.02, -1.15, 0.052 * G, 0.062 * G],
      [0, 1.05, -1.6 * T, 0.026 * G, 0.03 * G],
      [0, 1.13, -2.05 * T, 0.016, 0.017],
    ],
    { k: 0.07, rig: tail, wa: [0, 1], tag: 'tail', n: 4 },
  );
  S.chain(
    nk.map(([y, z, a, b]) => [0, y, z, a, b]),
    { k: 0.07, rig: neck, wa: [0.1, 1], tag: 'neck', n: 4 },
  );
  // hind leg: heavy thigh, drumstick, long ankle, three toes
  const lx = 0.16 * G;
  const kx = 0.2 * G + 0.01;
  const k3 = kx + 0.005;
  S.chain(
    [
      [lx * 0.75, 1.06, -0.12, 0.085 * L, 0.19 * L],
      [lx, 0.9, -0.04, 0.105 * L, 0.18 * L],
      [kx - 0.01, 0.74, 0.07, 0.085 * L, 0.125 * L],
      [kx, 0.62, 0.13, 0.062 * L, 0.078 * L],
    ],
    { k: 0.06, rig: leg, wb: [0.75, 1], tag: 'body', n: 3 },
  );
  S.chain(
    [
      [kx, 0.64, 0.13, 0.06 * L, 0.072 * L],
      [kx, 0.53, 0.035, 0.064 * L, 0.088 * L],
      [kx, 0.41, -0.075, 0.042 * L, 0.054 * L],
      [k3, 0.29, -0.165, 0.03 * L, 0.04 * L],
    ],
    { k: 0.035, rig: leg, wa: 1, wb: 1, tag: 'body', n: 3 },
  );
  S.ell([k3, 0.29, -0.18], [0.032 * L, 0.036 * L, 0.034 * L], {
    k: 0.02,
    rig: leg,
    wa: 1,
    wb: 1,
    tag: 'foot',
  });
  S.chain(
    [
      [k3, 0.29, -0.165, 0.03 * L, 0.036 * L],
      [k3, 0.17, -0.095, 0.026 * L, 0.028 * L],
      [k3, 0.06, -0.03, 0.036 * L, 0.034 * L],
    ],
    { k: 0.02, rig: leg, wa: 1, wb: 1, tag: 'foot' },
  );
  const toes = [];
  for (const [d, l] of [
    [-1, 0.17],
    [0, 0.24],
    [1, 0.19],
  ]) {
    const X = (q) => k3 + d * (0.018 + q * 0.3) * L;
    const z = -0.03;
    S.chain(
      [
        [X(0), 0.05, z, 0.028 * L, 0.03 * L],
        [X(l * 0.4), 0.052, z + l * 0.42, 0.021 * L, 0.026 * L],
        [X(l * 0.7), 0.036, z + l * 0.74, 0.024 * L, 0.022 * L],
        [X(l), 0.03, z + l, 0.017 * L, 0.02 * L],
      ],
      { k: 0.016, rig: leg, wa: 1, wb: 1, tag: 'foot', n: 2 },
    );
    if (o.sickle && d < 0) {
      toes.push([
        [X(l * 0.5), 0.06, z + l * 0.5],
        [X(l * 0.5) - 0.005, 0.16, z + l * 0.62],
        [X(l * 0.55) - 0.005, 0.13, z + l * 0.95],
      ]);
    } else {
      toes.push([
        [X(l * 0.95), 0.036, z + l * 0.95],
        [X(l * 1.12), 0.034, z + l * 1.14],
        [X(l * 1.2), 0.008, z + l * 1.26],
      ]);
    }
  }
  S.seg([k3 - 0.01, 0.07, -0.05], [k3 - 0.03, 0.03, -0.12], 0.018 * L, 0.011 * L, {
    k: 0.012,
    rig: leg,
    wa: 1,
    wb: 1,
    tag: 'foot',
  });
  // arms
  const ax = 0.13 * G;
  const el = [ax + 0.07 * G, 0.96 - 0.17 * Ar, 0.39 - 0.03 * Ar];
  const wr = [ax + 0.045 * G, 0.93 - 0.2 * Ar, 0.42 + 0.13 * Ar];
  const q = 0.55 + 0.45 * Ar;
  const claws = [];
  if (Ar) {
    S.chain(
      [
        [ax, 0.97, 0.42, 0.05 * q, 0.07 * q],
        [...el, 0.034 * q, 0.042 * q],
      ],
      { k: 0.04, rig: arm, wa: [0.4, 1], tag: 'body', n: 2 },
    ).chain(
      [
        [...el, 0.034 * q, 0.042 * q],
        [
          (el[0] + wr[0]) / 2,
          (el[1] + wr[1]) / 2 - 0.01,
          (el[2] + wr[2]) / 2,
          0.034 * q,
          0.038 * q,
        ],
        [...wr, 0.02 * q, 0.022 * q],
      ],
      { k: 0.016, rig: arm, wa: 1, tag: 'body', n: 2 },
    );
    for (const d of o.fingers === 2 ? [-0.7, 0.7] : [-1, 0, 1]) {
      const f = [wr[0] + d * 0.028 * q, wr[1] - 0.045 * Ar, wr[2] + 0.075 * Ar];
      S.seg(wr, f, 0.015 * q, 0.011 * q, { k: 0.012, rig: arm, wa: 1, tag: 'foot' });
      const cl = (o.claws || 0.05) * q;
      claws.push([
        f,
        [f[0] + d * cl * 0.22, f[1] - cl * 0.28, f[2] + cl * 0.62],
        [f[0] + d * cl * 0.34, f[1] - cl * 1.05, f[2] + cl * 0.92],
      ]);
    }
  }
  // head
  const e = nk[nk.length - 1];
  const hs = o.hs || 1;
  const jaw = S.rig(null, [A.NECK, 0, nk[0][0], nk[0][1]]);
  const H = HEAD[o.head];
  let sk;
  S.in(e[0] + (o.headUp || 0), e[1], o.look || 0, hs, () => {
    sk = head(
      S,
      neck,
      jaw,
      {
        ...H,
        more:
          H.dome || o.crest
            ? (q) => {
                if (H.dome) {
                  crown(q, o.dome);
                }
                if (o.crest) {
                  q.chain(
                    [
                      [0, 0.1, 0.13, 0.01, 0.02],
                      [0, 0.145, 0.06, 0.016, 0.08],
                      [0, 0.145, -0.05, 0.014, 0.078],
                      [0, 0.095, -0.12, 0.01, 0.03],
                    ],
                    { k: 0.012, c: o.crest },
                  );
                }
                H.more?.(q);
              }
            : H.more,
      },
      o,
    );
  });
  const { W } = sk;
  S.rigs[jaw].a = [A.JAW, ...W(sk.jaw), H.line ? 0 : 1];
  o.FI = sk.paint;
  const P = hide(o);
  const cell = o.cell || 0.035;
  const hz = e[1] - 0.1 * hs;
  S.mesh(g, [[0.62], [-0.03, 2.4], [-2.1 * T - 0.1, hz + 0.012]], cell, P, { m: o.m ?? M.SKIN });
  S.mesh(
    g,
    [[0.4], [0.9, 2.6], [hz, e[1] + 1.05 * hs]],
    o.headCell || 0.0135 * Math.max(1, hs * 0.95),
    P,
    { m: o.m ?? M.SKIN },
  );
  const N1 = { a: [A.NECK, 0, nk[0][0], nk[0][1]], bob: BOB };
  const J1 = { a: S.rigs[jaw].a, b: S.rigs[jaw].b, bob: BOB };
  const LG = (s) => ({
    a: [s > 0 ? A.SHINL : A.SHINR, s * kx, 0.63, 0.13],
    b: [s > 0 ? A.LEGL : A.LEGR, s * lx, 1, -0.08],
  });
  toes.forEach((t, i) =>
    horn(g, t, (o.sickle && i === 0 ? 0.024 : 0.016) * L, {
      c: HORN,
      tip: '#171210',
      pin: LG,
      flat: 1.3,
    }),
  );
  claws.forEach((c) =>
    horn(g, c, (o.claws > 0.1 ? 0.02 : 0.011) * q, {
      c: o.clawC || HORN,
      tip: '#171210',
      pin: (s) => ({ a: [A.ARMB, s * ax, 0.95, 0.42], bob: BOB }),
      flat: 1.4,
    }),
  );
  sk.deco(g, N1, J1);
  const r = {
    S,
    W,
    N1,
    G,
    H: { f: (H.corner ?? H.eye[1]) + 0.03, y: at1(H.up, H.eye[1], 2) + 0.012 },
  };
  if (o.tack) {
    tack(g, r, o.tack);
  }
  return r;
}

// saddle cloth, saddle, one breast strap and the reins
function tack(g, r, o) {
  const { S, W, N1, G, H } = r;
  const zs = o.z ?? -0.02;
  const len = o.len || 0.27;
  const top = S.top(zs);
  drape(g, S, {
    y: 1,
    z0: zs - len,
    z1: zs + len * 0.95,
    off: 0.028,
    drop: o.drop ?? 0.16,
    team: o.c ? 0 : 1,
    c: o.c,
    m: o.m,
    trim: o.trim || GOLD,
    trimM: o.trimM,
    cut: 0.35,
    arc: o.arc || 1.95,
    swing: [-0.34, -0.26, -0.17, -0.08, 0, 0.08, 0.17, 0.26],
  }); // hangs clear of the thigh's whole stride
  const rs = o.rs || 1;
  g.tube(
    [
      [0, 0.16, -0.2, 0.1, 0.025],
      [0, 0.1, -0.17, 0.13, 0.05],
      [0, 0.055, -0.06, 0.125, 0.045],
      [0, 0.06, 0.06, 0.115, 0.04],
      [0, 0.12, 0.15, 0.06, 0.04],
      [0, 0.17, 0.17, 0.03, 0.025],
    ].map(([, y, z, a, b]) => [0, top + y * rs, zs + z * rs, a * rs, b * rs]),
    { c: LEATHER, s: 9, bob: BOB },
  );
  band(g, S, [0, 1.0, 0.43], [0, -0.18, 1], 0.05, {
    c: o.collar || LEATHER,
    m: o.collar ? M.METAL : M.PLAIN,
    off: 0.016,
    n: 20,
    pin: { bob: BOB },
  });
  const f = H.f;
  const hand = [0.03 * rs, top + (0.19 + (o.lift || 0)) * rs, zs + 0.21 * rs];
  const p = S.ray(W([0, H.y, f]), [1, 0, 0]) || W([0.06, H.y, f]);
  for (const s of sides) {
    const mid = [s * (0.16 * G), (p[1] + hand[1]) / 2 - 0.06, (p[2] + hand[2]) / 2 - 0.02];
    const P = spline([[s * p[0], p[1], p[2]], mid, hand], 4);
    g.tube(
      P.map((q) => [...q, 0.007, 0.007]),
      { c: '#3b2415', s: 4, a: N1.a, bob: BOB, w: (t) => 1 - t },
    );
  }
}

// ---------------------------------------------------------------- four-legged dinosaurs
// legs: [{x, z, hip, knee, r, front, splay}] pillar legs with a bent knee or elbow and toenails
function limbs(S, list) {
  return list.map((l) => {
    const { x, z, hip, r, front } = l;
    const knee = l.knee ?? hip * 0.42;
    const b = front ? -1 : 1;
    const kx = x + (l.splay || 0);
    const kz = z + b * r * 0.55;
    const R = S.rig(
      [front ? A.SHINR : A.SHINL, kx, knee, kz, 0.6],
      [front ? A.LEGR : A.LEGL, x, hip, z, 0.55],
      true,
    );
    S.rigs[R].leg = 1;
    const fz = z + (l.foot ?? r * 0.1);
    S.chain(
      [
        [x * 0.82, hip * 1.02, z - b * r * 0.1, r * 1.15, r * 1.9],
        [x * 0.97, hip * 0.78, z + b * r * 0.15, r * 1.2, r * 1.55],
        [kx, (hip * 0.78 + knee) / 2, z + b * r * 0.5, r * 1.0, r * 1.12],
        [kx, knee, kz, r * 0.82, r * 0.86],
      ],
      { k: r * 0.7, rig: R, wb: [0.55, 1], tag: 'body', n: 3 },
    );
    S.chain(
      [
        [kx, knee * 1.05, kz, r * 0.82, r * 0.86],
        [kx, knee * 0.62, (kz + fz) / 2, r * 0.72, r * 0.74],
        [kx, r * 0.5, fz, r * 0.86, r * 0.9],
      ],
      { k: r * 0.3, rig: R, wa: 1, wb: 1, tag: 'foot', n: 3, rt: r * 0.4 },
    );
    S.ell([kx, r * 0.36, fz + r * 0.28], [r * 1.02, r * 0.4, r * 1.12], {
      k: r * 0.3,
      rig: R,
      wa: 1,
      wb: 1,
      tag: 'foot',
    });
    for (const d of l.toes || [-0.75, -0.25, 0.25, 0.75]) {
      S.ell(
        [
          kx + Math.sin(d * 1.25) * r * 0.98,
          r * 0.3,
          fz + r * 0.25 + Math.cos(d * 1.25) * r * 1.08,
        ],
        [r * 0.25, r * 0.27, r * 0.24],
        { k: r * 0.08, rig: R, wa: 1, wb: 1, c: l.nail || '#b9a77e' },
      );
    }
    return R;
  });
}

export function trike(g, p) {
  const S = new Sculpt({ bob: 0.02, sig: 0.045 });
  const sk = {
    base: '#877a5e',
    belly: '#cdbb92',
    dark: '#3b3527',
    back: '#57503e',
    limb: '#6e644e',
    pat: 'bands',
    freq: 7.5,
    amt: 0.72,
    mottle: 0.8,
  };
  const tail = S.rig([A.TAIL, 0, 0.82, -0.75]);
  const neck = S.rig([A.NECK, 0, 0.84, 0.5, 0.6]);
  const jaw = S.rig(null, [A.NECK, 0, 0.84, 0.5, 0.6]);
  S.chain(
    [
      [0, 0.82, -0.82, 0.16, 0.2],
      [0, 0.95, -0.52, 0.31, 0.36],
      [0, 0.98, -0.12, 0.4, 0.44],
      [0, 0.92, 0.26, 0.35, 0.4],
      [0, 0.84, 0.54, 0.24, 0.29],
    ],
    { k: 0.1, tag: 'body' },
  )
    .ell([0.24, 0.86, -0.5], [0.17, 0.28, 0.28], { k: 0.1 })
    .ell([0.25, 0.82, 0.36], [0.14, 0.25, 0.2], { k: 0.09 })
    .chain(
      [
        [0, 0.84, -0.74, 0.19, 0.22],
        [0, 0.66, -1.08, 0.12, 0.14],
        [0, 0.5, -1.36, 0.06, 0.07],
        [0, 0.42, -1.62, 0.015, 0.018],
      ],
      { k: 0.1, rig: tail, wa: [0, 1], tag: 'tail' },
    )
    .chain(
      [
        [0, 0.86, 0.5, 0.24, 0.28],
        [0, 0.84, 0.74, 0.19, 0.22],
      ],
      { k: 0.1, rig: neck, wa: [0.1, 1], tag: 'neck' },
    );
  limbs(S, [
    { x: 0.27, z: -0.5, hip: 0.8, r: 0.125 },
    { x: 0.29, z: 0.4, hip: 0.68, r: 0.115, front: 1, splay: 0.05 },
  ]);
  let W;
  let H;
  const N1 = { a: [A.NECK, 0, 0.84, 0.5, 0.6], bob: 0.02 };
  S.in(0.92, 0.84, 0.3, 1, () => {
    H = head(S, neck, jaw, HEAD.trike, sk);
    W = H.W;
    S.def = { rig: neck, wa: 1, tag: 'head' };
    S.seg([0.12, -0.05, 0.0], [0.23, -0.12, -0.06], 0.075, 0.03, { k: 0.07 });
    S.seg([0, 0.25, -0.2], [0, 0.2504, -0.1994], [0.47, 0.42], [0.47, 0.42], { rt: 0.05, k: 0.07 });
    S.def = {};
  });
  S.rigs[jaw].a = [A.JAW, ...W(H.jaw), HEAD.trike.line ? 0 : 1];
  sk.FI = H.paint;
  const J1 = { a: S.rigs[jaw].a, b: S.rigs[jaw].b, bob: N1.bob };
  const P = hide(sk);
  S.mesh(g, [[0.7], [-0.03, 1.7], [-1.7, 0.62]], 0.0378, P, { m: M.SKIN });
  S.mesh(g, [[0.7], [0.2, 1.7], [0.608, 1.7]], 0.021, P, { m: M.SKIN });
  H.deco(g, N1, J1);
  horn(
    g,
    [W([0.105, 0.13, 0.1]), W([0.15, 0.24, 0.24]), W([0.18, 0.33, 0.46]), W([0.17, 0.43, 0.74])],
    0.06,
    { c: '#8a785a', tip: '#e9dcb8', s: 9, n: 4, pow: 0.7, pin: N1 },
  );
  horn(g, [W([0, 0.05, 0.36]), W([0, 0.13, 0.4]), W([0, 0.2, 0.47])], 0.042, {
    c: '#8a785a',
    tip: '#e2d3ab',
    s: 8,
    pin: N1,
  });
  const FP = (a, q) =>
    W([
      Math.sin(a) * 0.47 * q,
      0.25 + Math.cos(a) * 0.42 * q * 0.83,
      -0.2 - Math.cos(a) * 0.42 * q * 0.55,
    ]);
  for (let i = 0; i < 15; i++) {
    const a = (i / 14 - 0.5) * 3.7;
    horn(g, [FP(a, 0.97), FP(a, 1.07)], 0.03, {
      one: 1,
      c: '#a08f6c',
      tip: '#cfc09a',
      pin: N1,
      n: 2,
    });
  }
  // a cloth in the owner's colour and a saddle
  drape(g, S, {
    y: (z) => 0.9 + (z < -0.3 ? 0 : 0.02),
    z0: -0.5,
    z1: 0.22,
    off: 0.03,
    drop: 0.22,
    team: 1,
    trim: GOLD,
    nz: 9,
    arc: 1.85,
  });
  band(g, S, [0, 0.86, 0.42], [0, 0, 1], 0.06, {
    c: LEATHER,
    off: 0.02,
    n: 22,
    pin: { bob: 0.02 },
  });
  const t = S.top(-0.08);
  g.tube(
    [
      [0, t + 0.14, -0.25, 0.13, 0.03],
      [0, t + 0.09, -0.21, 0.15, 0.05],
      [0, t + 0.06, -0.08, 0.14, 0.045],
      [0, t + 0.12, 0.06, 0.06, 0.04],
    ],
    { c: LEATHER, s: 9, bob: 0.02 },
  );
  g.at(
    0,
    t - 0.19 * p,
    -0.08,
    (k) =>
      human(k, {
        seated: 1,
        reins: 1,
        wide: 1,
        armour: '#6d6a62',
        helm: 'great',
        helmC: '#7d7a70',
        weapon: 'sword',
        cape: true,
      }),
    { s: p, bob: 0.02 },
  );
}

export function proto(g) {
  const S = new Sculpt({ bob: 0.02, sig: 0.03 });
  const sk = {
    base: '#b08a58',
    belly: '#e2cfa2',
    dark: '#6e4a2a',
    limb: '#94744a',
    pat: 'bands',
    freq: 13,
    amt: 0.75,
    mottle: 0.6,
  };
  const tail = S.rig([A.TAIL, 0, 0.55, -0.42]);
  const neck = S.rig([A.NECK, 0, 0.56, 0.34, 0.8]);
  const jaw = S.rig(null, [A.NECK, 0, 0.56, 0.34, 0.8]);
  S.chain(
    [
      [0, 0.56, -0.5, 0.1, 0.13],
      [0, 0.62, -0.28, 0.18, 0.21],
      [0, 0.61, 0.0, 0.21, 0.24],
      [0, 0.56, 0.24, 0.17, 0.2],
      [0, 0.54, 0.4, 0.12, 0.15],
    ],
    { k: 0.06, tag: 'body' },
  )
    .ell([0.13, 0.56, -0.28], [0.09, 0.17, 0.16], { k: 0.06 })
    .ell([0.13, 0.52, 0.22], [0.075, 0.14, 0.11], { k: 0.05 })
    .chain(
      [
        [0, 0.57, -0.44, 0.115, 0.14],
        [0, 0.5, -0.72, 0.075, 0.1],
        [0, 0.4, -0.98, 0.035, 0.05],
        [0, 0.36, -1.18, 0.008, 0.012],
      ],
      { k: 0.06, rig: tail, wa: [0, 1], tag: 'tail' },
    )
    .chain(
      [
        [0, 0.56, 0.34, 0.13, 0.16],
        [0, 0.58, 0.52, 0.1, 0.12],
      ],
      { k: 0.06, rig: neck, wa: [0.1, 1], tag: 'neck' },
    );
  limbs(S, [
    { x: 0.15, z: -0.27, hip: 0.52, r: 0.062, nail: '#5c4a34' },
    { x: 0.15, z: 0.24, hip: 0.42, r: 0.054, front: 1, splay: 0.035, nail: '#5c4a34' },
  ]);
  let W;
  let H;
  const N1 = { a: [A.NECK, 0, 0.56, 0.34, 0.8], bob: 0.02 };
  // big head with a short hooked beak and an upright frill
  S.in(0.66, 0.56, 0.22, 0.98, () => {
    H = head(S, neck, jaw, HEAD.proto, sk);
    W = H.W;
    S.def = { rig: neck, wa: 1, tag: 'head' };
    S.seg([0.08, -0.04, 0.0], [0.17, -0.09, -0.05], 0.055, 0.02, { k: 0.05 });
    S.seg([0, 0.2, -0.12], [0, 0.2005, -0.11913], [0.3, 0.27], [0.3, 0.27], { rt: 0.036, k: 0.05 });
    S.def = {};
  });
  S.rigs[jaw].a = [A.JAW, ...W(H.jaw), HEAD.proto.line ? 0 : 1];
  sk.FI = H.paint;
  const J1 = { a: S.rigs[jaw].a, b: S.rigs[jaw].b, bob: N1.bob };
  const Q = hide(sk);
  const or = col('#c0592a');
  const cr = col('#e8c890');
  const P = (x, y, z, nx, ny, nz, k, ao, cav) => {
    let c = Q(x, y, z, nx, ny, nz, k, ao, cav);
    if (k.tag === 'head' && nz > 0.1 && y > 0.76) {
      const q = W([0.13, 0.27, -0.1]);
      const d = Math.hypot(Math.abs(x) - q[0], y - q[1]);
      c = mix(c, d < 0.06 ? shade(or, 0.5) : d < 0.095 ? cr : or, 0.75 * smooth(0.76, 0.82, y));
    }
    return c;
  };
  S.mesh(g, [[0.45], [-0.02, 1.2], [-1.25, 0.4]], 0.0259, P, { m: M.SKIN });
  S.mesh(g, [[0.45], [0.2, 1.25], [0.39, 1.1]], 0.0145, P, { m: M.SKIN });
  H.deco(g, N1, J1);
}

export function stego(g, p) {
  const S = new Sculpt({ bob: 0.02, sig: 0.045 });
  const sk = {
    base: '#a5763f',
    belly: '#e0c48c',
    dark: '#4a2a18',
    back: '#6b3f22',
    limb: '#6f4b2c',
    pat: 'bands',
    freq: 8.5,
    amt: 0.7,
    mottle: 0.7,
  };
  const tail = S.rig([A.TAIL, 0, 0.95, -0.78]);
  const neck = S.rig([A.NECK, 0, 0.72, 0.52, 0.6]);
  const jaw = S.rig(null, [A.NECK, 0, 0.72, 0.52, 0.6]);
  S.chain(
    [
      [0, 0.96, -0.88, 0.15, 0.2],
      [0, 1.1, -0.56, 0.27, 0.35],
      [0, 1.12, -0.16, 0.33, 0.42],
      [0, 0.95, 0.22, 0.29, 0.37],
      [0, 0.76, 0.52, 0.18, 0.23],
    ],
    { k: 0.1, tag: 'body' },
  )
    .ell([0.21, 0.98, -0.52], [0.14, 0.32, 0.26], { k: 0.09 })
    .ell([0.21, 0.74, 0.3], [0.11, 0.2, 0.15], { k: 0.07 })
    .chain(
      [
        [0, 0.98, -0.78, 0.17, 0.22],
        [0, 0.88, -1.15, 0.11, 0.14],
        [0, 0.8, -1.5, 0.065, 0.08],
        [0, 0.84, -1.86, 0.03, 0.034],
      ],
      { k: 0.1, rig: tail, wa: [0, 1], tag: 'tail' },
    )
    .chain(
      [
        [0, 0.78, 0.46, 0.19, 0.24],
        [0, 0.74, 0.74, 0.12, 0.15],
        [0, 0.78, 0.96, 0.082, 0.1],
        [0, 0.84, 1.12, 0.066, 0.074],
      ],
      { k: 0.1, rig: neck, wa: [0.1, 1], tag: 'neck' },
    );
  limbs(S, [
    { x: 0.24, z: -0.5, hip: 0.95, r: 0.118, toes: [-0.6, 0, 0.6] },
    { x: 0.24, z: 0.34, hip: 0.58, r: 0.09, front: 1, splay: 0.05 },
  ]);
  let W;
  let H;
  const N1 = { a: [A.NECK, 0, 0.72, 0.52, 0.6], bob: 0.02 };
  S.in(0.87, 1.14, 0.12, 1.25, () => {
    H = head(S, neck, jaw, HEAD.stego, sk);
    W = H.W;
  });
  S.rigs[jaw].a = [A.JAW, ...W(H.jaw), HEAD.stego.line ? 0 : 1];
  sk.FI = H.paint;
  const J1 = { a: S.rigs[jaw].a, b: S.rigs[jaw].b, bob: N1.bob };
  const P = hide(sk);
  S.mesh(g, [[0.6], [-0.03, 1.7], [-1.95, 1.0]], 0.0378, P, { m: M.SKIN });
  S.mesh(g, [[0.3], [0.45, 1.15], [0.988, 1.7]], 0.016, P, { m: M.SKIN });
  H.deco(g, N1, J1);
  // two rows of broad leaf-shaped plates, tallest over the hips
  for (let i = 0; i < 13; i++) {
    const s = i % 2 ? 1 : -1;
    const t = i / 12;
    const z = 0.92 - t * 2.3;
    if (z > 0.2 && z < 0.5) {
      continue;
    }
    const mid = z < 0.3 && z > -0.55;
    const h = 0.13 + Math.pow(Math.sin(Math.PI * Math.min(1, t * 0.96 + 0.05)), 1.3) * 0.43;
    const w = h * 0.36;
    const y0 = S.top(z);
    const x = (mid ? 0.13 : 0.04) * s;
    const y = mid ? S.top(z, 0.13) : y0;
    const lean = (mid ? 0.3 : 0.14) * s;
    const p = [x, y - 0.04, z];
    const pin = S.pin([0, y0, z]);
    const up = [Math.sin(lean), Math.cos(lean), 0];
    const Q = (u, v, d) =>
      add(
        add(add(p, up, v * h), [0, 0, 1], u * w - v * h * 0.2),
        [Math.cos(lean), -Math.sin(lean), 0],
        d,
      );
    const wd = (v) => Math.pow(Math.sin(Math.PI * Math.min(1, 0.2 + v * 0.8)), 0.8);
    for (const d of [1, -1]) {
      const G = Array.from({ length: 7 }, (_, a) =>
        Array.from({ length: 5 }, (_, b) => {
          const v = a / 6;
          const u = b / 2 - 1;
          return Q(u * wd(v), v, d * 0.022 * (1 - u * u) * (1 - v * 0.8));
        }),
      );
      sheet(g, d > 0 ? G : G.map((r) => [...r].reverse()), () => ({
        m: M.PLAIN,
        ...pin,
        cv: (a, b) =>
          mix(
            mix('#5a3018', '#a85a28', smooth(0, 0.6, a / 6)),
            '#e0b468',
            smooth(0.5, 1, a / 6 + Math.abs(b / 2 - 1) * 0.35) * 0.8,
          ),
      }));
    }
  }
  for (const [z, l] of [
    [-1.62, 0.36],
    [-1.77, 0.32],
  ]) {
    const y = S.top(z) - 0.03;
    horn(
      g,
      [
        [0.02, y, z],
        [0.15, y + 0.1, z - 0.06],
        [l * 0.86, y + 0.16, z - l * 0.5],
      ],
      0.036,
      { c: '#a89871', tip: '#efe3c2', s: 7, pin: S.pin([0, y, z]) },
    );
  }
  // stone thrower on a pack frame
  const t = S.top(-0.1);
  drape(g, S, { y: 1.0, z0: -0.42, z1: 0.2, off: 0.03, drop: 0.2, team: 1, trim: GOLD, arc: 1.8 });
  g.box(0, t + 0.03, -0.12, 0.32, 0.05, 0.7, { c: WOOD, m: M.WOOD, bob: 0.02 });
  for (const s of sides) {
    g.box(s * 0.14, t + 0.08, 0.02, 0.05, 0.34, 0.07, { c: '#7a5030', m: M.WOOD, bob: 0.02 });
    g.rod([s * 0.14, t + 0.4, 0.02], [s * 0.14, t + 0.06, -0.36], 0.022, { c: WOOD, bob: 0.02 });
  }
  g.box(0, t + 0.4, 0.02, 0.36, 0.05, 0.07, { c: '#7a5030', m: M.WOOD, bob: 0.02 });
  g.cyl(-0.13, t + 0.13, -0.3, 0.05, 0.05, 0.26, {
    c: BRONZE,
    m: M.METAL,
    r: [0, 0, -1.57],
    bob: 0.02,
  });
  const L = [A.SLING, 0, t + 0.12, 0.02];
  g.rod([0, t + 0.12, 0.02], [0, t + 0.45, -0.64], 0.026, { c: '#54351b', a: L, bob: 0.02 });
  g.cyl(0, t + 0.43, -0.68, 0.06, 0.11, 0.07, { c: LEATHER, a: L, bob: 0.02 });
  g.ball(0, t + 0.53, -0.69, 0.08, 0.08, 0.08, {
    c: '#77736b',
    m: M.STONE,
    s: 8,
    k: 6,
    lump: 0.08,
    a: L,
    bob: 0.02,
  });
  for (const z of [-0.36, 0.14]) {
    band(g, S, [0, 1, z], [0, 0, 1], 0.04, { off: 0.07, n: 20, pin: { bob: 0.02 } });
  }
  const rt = S.top(0.36);
  g.at(
    0,
    rt - 0.22 * p,
    0.34,
    (k) =>
      human(k, {
        seated: 1,
        reins: 1,
        wide: 0.8,
        helm: 'kettle',
        weapon: 'none',
        armour: '#6d6a62',
      }),
    { s: p, bob: 0.02 },
  );
}

export function ankylo(g, p) {
  const S = new Sculpt({ bob: 0.015, sig: 0.045 });
  const sk = {
    base: '#7d7650',
    belly: '#cdb887',
    dark: '#33331f',
    back: '#4b4a33',
    limb: '#67613f',
    pat: 'mottle',
    amt: 0.6,
    mottle: 0.9,
  };
  const tail = S.rig([A.TAIL, 0, 0.62, -0.78]);
  const neck = S.rig([A.NECK, 0, 0.64, 0.62, 0.5]);
  const jaw = S.rig(null, [A.NECK, 0, 0.64, 0.62, 0.5]);
  const ax = () => 0.62;
  S.chain(
    [
      [0, 0.64, -0.86, 0.2, 0.17],
      [0, 0.72, -0.52, 0.43, 0.3],
      [0, 0.75, -0.08, 0.52, 0.36],
      [0, 0.7, 0.34, 0.45, 0.31],
      [0, 0.64, 0.62, 0.27, 0.22],
    ],
    { k: 0.1, tag: 'body' },
  )
    .chain(
      [
        [0, 0.64, -0.8, 0.21, 0.17],
        [0, 0.56, -1.14, 0.12, 0.11],
        [0, 0.53, -1.5, 0.07, 0.065],
        [0, 0.56, -1.78, 0.06, 0.055],
      ],
      { k: 0.1, rig: tail, wa: [0, 1], tag: 'tail' },
    )
    .chain(
      [
        [0, 0.66, 0.56, 0.25, 0.21],
        [0, 0.66, 0.8, 0.19, 0.165],
      ],
      { k: 0.08, rig: neck, wa: [0.1, 1], tag: 'neck' },
    );
  limbs(S, [
    { x: 0.36, z: -0.48, hip: 0.6, r: 0.12 },
    { x: 0.37, z: 0.38, hip: 0.54, r: 0.112, front: 1, splay: 0.05 },
  ]);
  S.def = { rig: tail, wa: 1, c: '#8d7c54' };
  S.ell([0.09, 0.56, -1.86], [0.12, 0.09, 0.15], { k: 0.04 }).ell(
    [0, 0.57, -1.97],
    [0.09, 0.08, 0.1],
    { k: 0.04 },
  );
  S.def = {};
  let W;
  let H;
  const N1 = { a: [A.NECK, 0, 0.64, 0.62, 0.5], bob: 0.015 };
  // broad low head with a horn at each corner; the back is a dark banded shell
  S.in(0.68, 0.88, 0.16, 1, () => {
    H = head(S, neck, jaw, HEAD.ankylo, sk);
    W = H.W;
  });
  S.rigs[jaw].a = [A.JAW, ...W(H.jaw), HEAD.ankylo.line ? 0 : 1];
  sk.FI = H.paint;
  const J1 = { a: S.rigs[jaw].a, b: S.rigs[jaw].b, bob: N1.bob };
  const Q = hide(sk);
  const sh = col('#3f3d33');
  const P = (x, y, z, nx, ny, nz, k, ao, cav) => {
    let c = Q(x, y, z, nx, ny, nz, k, ao, cav);
    if (k.tag === 'body' || k.tag === 'neck' || k.tag === 'tail' || k.tag === 'head') {
      const e =
        smooth(0.9, 0.8, z + (noise(x * 9, 5, y * 9) - 0.5) * 0.05) *
        smooth(0.0, 0.06, y - 0.62 + (noise(z * 7, 3, Math.abs(x) * 7) - 0.5) * 0.05);
      const gr = 1 - 0.5 * smooth(0.16, 0.04, Math.abs(((z * 4.2 + 40) % 1) - 0.5));
      c = mix(
        c,
        shade(
          sh,
          (0.75 + 0.5 * noise(x * 26, y * 26, z * 26)) * gr * (0.8 + 0.5 * Math.max(0, ny)),
        ),
        e * 0.95,
      );
    }
    return c;
  };
  S.mesh(g, [[0.72], [-0.03, 1.25], [-2.12, 0.74]], 0.0371, P, { m: M.SKIN });
  S.mesh(g, [[0.5], [0.3, 1.05], [0.728, 1.36]], 0.0195, P, { m: M.SKIN });
  H.deco(g, N1, J1);
  horn(g, [W([0.16, 0.08, -0.06]), W([0.24, 0.12, -0.1]), W([0.31, 0.14, -0.16])], 0.055, {
    c: '#a89871',
    tip: '#e9ddba',
    flat: 0.8,
    s: 7,
    pin: N1,
  });
  horn(g, [W([0.15, -0.05, 0.0]), W([0.21, -0.09, -0.02]), W([0.27, -0.12, -0.06])], 0.045, {
    c: '#a89871',
    tip: '#e9ddba',
    flat: 0.8,
    s: 7,
    pin: N1,
  });
  for (const z of [0.5, 0.26, 0.02, -0.22, -0.46, -0.7]) {
    for (const a of [0.4, 0.95]) {
      const p = S.ray([0, 0.62, z], [Math.sin(a), Math.cos(a), 0]);
      if (p) {
        horn(
          g,
          [
            add(p, [Math.sin(a), Math.cos(a), 0], -0.015),
            add(p, [Math.sin(a), Math.cos(a), -0.3], 0.05),
          ],
          0.04,
          { c: '#b3a586', tip: '#ded3b6', n: 2, pin: { bob: 0.015 } },
        );
      }
    }
  }
  for (let i = 0; i < 5; i++) {
    const z = 0.46 - i * 0.26;
    const p = S.ray([0, 0.62, z], [1, -0.04, 0]);
    if (!p) {
      continue;
    }
    const l = 0.2 - Math.abs(i - 1.6) * 0.02;
    const q = [p[0] - 0.03, p[1], z];
    horn(g, [q, add(q, [l * 0.6, 0.02, -0.02]), add(q, [l * 1.1, 0.03, -0.1])], 0.065, {
      c: '#a4936a',
      tip: '#ece0bf',
      flat: 0.72,
      s: 7,
      pin: { bob: 0.015 },
    });
  }
  // gun carriage
  const t = S.top(-0.08) + 0.02;
  const b = { bob: 0.015 };
  drape(g, S, {
    y: 0.66,
    z0: -0.42,
    z1: 0.24,
    off: 0.075,
    drop: 0.1,
    team: 1,
    trim: GOLD,
    arc: 1.5,
    cut: 0.2,
  });
  g.box(0, t + 0.05, -0.22, 0.66, 0.06, 1.28, { c: WOOD, m: M.WOOD, ...b });
  for (const z of [-0.45, -0.05, 0.3]) {
    band(g, S, [0, 0.68, z], [0, 0, 1], 0.05, { off: 0.118, c: LEATHER, n: 22, pin: b });
  }
  for (const s of sides) {
    g.box(s * 0.15, t + 0.11, 0.0, 0.06, 0.22, 0.56, { c: '#7a5030', m: M.WOOD, tz: 0.7, ...b });
    g.at(
      s * 0.31,
      t + 0.16,
      -0.3,
      (k) => {
        k.cyl(0, -0.03, 0, 0.15, 0.15, 0.06, { c: '#5a3a20', m: M.WOOD, s: 14, bot: 1 });
        k.cyl(0, 0.031, 0, 0.05, 0.04, 0.03, { c: STEEL, m: M.METAL, s: 8 });
        k.cyl(0, -0.036, 0, 0.16, 0.16, 0.035, { c: STEEL, m: M.METAL, s: 14, open: 1 });
      },
      { rz: -s * 1.57, ...b },
    );
  }
  const Rr = { a: [A.RECOIL, 0, t + 0.25, 0], ...b };
  const y = t + 0.3;
  g.tube(
    [
      [0, y - 0.06, -0.56, 0.03, 0.03],
      [0, y - 0.06, -0.5, 0.055, 0.055],
      [0, y - 0.06, -0.46, 0.05, 0.05],
      [0, y - 0.05, -0.42, 0.14, 0.14],
      [0, y - 0.045, -0.36, 0.15, 0.15],
      [0, y - 0.03, -0.1, 0.135, 0.135],
      [0, y - 0.025, -0.08, 0.15, 0.15],
      [0, y - 0.02, -0.03, 0.15, 0.15],
      [0, y - 0.015, -0.01, 0.13, 0.13],
      [0, y + 0.02, 0.34, 0.112, 0.112],
      [0, y + 0.022, 0.36, 0.125, 0.125],
      [0, y + 0.026, 0.4, 0.125, 0.125],
      [0, y + 0.028, 0.42, 0.108, 0.108],
      [0, y + 0.06, 0.8, 0.098, 0.098],
      [0, y + 0.065, 0.83, 0.13, 0.13],
      [0, y + 0.072, 0.93, 0.135, 0.135],
      [0, y + 0.074, 0.95, 0.12, 0.12],
    ],
    {
      c: (q, a, i) => shade('#8d6a34', i === 6 || i === 7 || i === 10 || i === 11 ? 1.25 : 1),
      m: M.METAL,
      s: 16,
      ...Rr,
    },
  );
  g.tube(
    [
      [0, y + 0.074, 0.945, 0.085, 0.085],
      [0, y + 0.075, 0.953, 0.085, 0.085],
    ],
    { c: '#070605', s: 14, ...Rr },
  );
  g.cyl(0.2, t + 0.1, -0.52, 0.1, 0.1, 0.22, { c: '#5f3d22', m: M.WOOD, s: 10, ...b });
  for (const [x, w, ry] of [
    [0.21, 'none', -0.2],
    [-0.2, 'staff', 0.1],
  ]) {
    g.at(
      x,
      t + 0.112,
      -0.74,
      (k) => human(k, { still: 1, helm: 'kettle', armour: '#5a5a52', weapon: w }),
      { s: p, ry, ...b },
    );
  }
}

export function brachio(g, p) {
  const B = 0.03;
  const S = new Sculpt({ bob: B, sig: 0.09 });
  const sk = {
    base: '#8b8570',
    belly: '#cbc1a6',
    dark: '#4d4b3a',
    back: '#5f5c49',
    limb: '#7a7463',
    pat: 'net',
    freq: 7,
    amt: 0.7,
    mottle: 0.8,
    size: 2.3,
  };
  const tail = S.rig([A.TAIL, 0, 1.8, -1.1]);
  const neck = S.rig([A.NECK, 0, 2.35, 0.95, 0.45]);
  const jaw = S.rig(null, [A.NECK, 0, 2.35, 0.95, 0.45]);
  S.chain(
    [
      [0, 1.78, -1.3, 0.26, 0.32],
      [0, 1.95, -0.85, 0.5, 0.56],
      [0, 2.02, -0.2, 0.66, 0.74],
      [0, 2.14, 0.45, 0.6, 0.7],
      [0, 2.32, 0.95, 0.36, 0.44],
    ],
    { k: 0.2, tag: 'body' },
  )
    .ell([0.38, 1.72, -0.8], [0.24, 0.46, 0.42], { k: 0.18 })
    .ell([0.4, 1.98, 0.56], [0.22, 0.46, 0.36], { k: 0.16 })
    .chain(
      [
        [0, 1.8, -1.2, 0.29, 0.34],
        [0, 1.45, -1.85, 0.16, 0.2],
        [0, 1.05, -2.45, 0.08, 0.1],
        [0, 0.8, -3.0, 0.02, 0.022],
      ],
      { k: 0.18, rig: tail, wa: [0, 1], tag: 'tail' },
    );
  S.chain(
    [
      [0, 2.3, 0.85, 0.36, 0.44],
      [0, 2.75, 1.22, 0.24, 0.29],
      [0, 3.3, 1.45, 0.18, 0.21],
      [0, 3.85, 1.56, 0.145, 0.165],
      [0, 4.3, 1.62, 0.125, 0.135],
      [0, 4.5, 1.7, 0.115, 0.12],
    ],
    { k: 0.18, rig: neck, wa: [0.05, 1], tag: 'neck' },
  );
  limbs(S, [
    { x: 0.42, z: -0.78, hip: 1.62, r: 0.2, toes: [-0.6, 0, 0.6] },
    { x: 0.46, z: 0.6, hip: 1.95, knee: 0.9, r: 0.19, front: 1, toes: [-0.6, 0, 0.6] },
  ]);
  let W;
  let H;
  const N1 = { a: [A.NECK, 0, 2.35, 0.95, 0.45], bob: B };
  // small head with the high nasal arch
  S.in(4.52, 1.74, 0.22, 1.15, () => {
    H = head(S, neck, jaw, HEAD.brachio, sk);
    W = H.W;
  });
  S.rigs[jaw].a = [A.JAW, ...W(H.jaw), HEAD.brachio.line ? 0 : 1];
  sk.FI = H.paint;
  const J1 = { a: S.rigs[jaw].a, b: S.rigs[jaw].b, bob: N1.bob };
  const P = hide(sk);
  S.mesh(g, [[1], [-0.05, 3.0], [-3.1, 1.75]], 0.0728, P, { m: M.SKIN });
  S.mesh(g, [[0.5], [2.95, 4.2], [1.0, 2.0]], 0.0504, P, { m: M.SKIN });
  S.mesh(g, [[0.4], [4.17, 5], [1.3, 2.5]], 0.0235, P, { m: M.SKIN });
  H.deco(g, N1, J1);
  // howdah: caparison, timber fort, tower and archers
  const b = { bob: B };
  const t = S.top(-0.1);
  drape(g, S, {
    y: 1.95,
    z0: -0.95,
    z1: 0.5,
    off: 0.05,
    drop: 0.55,
    team: 1,
    trim: GOLD,
    nz: 12,
    n: 11,
    arc: 1.7,
    cut: 0.35,
  });
  for (const z of [-0.7, -0.1, 0.4]) {
    band(g, S, [0, 1.95, z], [0, 0, 1], 0.09, { off: 0.1, n: 26, pin: b });
  }
  const y = t + 0.08;
  const W1 = 1.42;
  const D = 1.58;
  const z0 = -0.18;
  g.box(0, y, z0, W1, 0.09, D, { c: '#5a3a20', m: M.WOOD, ...b });
  for (const [x, z, w, d] of [
    [0, D / 2, W1, 0.07],
    [0, -D / 2, W1, 0.07],
    [W1 / 2, 0, 0.07, D],
    [-W1 / 2, 0, 0.07, D],
  ]) {
    g.box(x, y + 0.08, z0 + z, w, 0.28, d, { c: '#7a5230', m: M.WOOD, ...b });
    for (let i = -2; i < 3; i++) {
      g.box(
        x + (w > 0.5 ? i * 0.29 : 0),
        y + 0.36,
        z0 + z + (d > 0.5 ? i * 0.32 : 0),
        w > 0.5 ? 0.14 : 0.08,
        0.11,
        d > 0.5 ? 0.14 : 0.08,
        { c: '#8a5f38', m: M.WOOD, ...b },
      );
    }
    for (let i = -1; i < 2; i++) {
      const px = x + (w > 0.5 ? i * 0.36 : Math.sign(x) * 0.045);
      const pz = z0 + z + (d > 0.5 ? i * 0.4 : Math.sign(z) * 0.045);
      g.at(
        px,
        y + 0.22,
        pz,
        (k) => k.cyl(0, 0, 0, 0.1, 0.1, 0.02, { team: 1, c: WHITE, m: M.WOOD, s: 10 }),
        { rx: w > 0.5 ? Math.sign(z) * 1.57 : 0, rz: d > 0.5 ? -Math.sign(x) * 1.57 : 0, ...b },
      );
    }
  }
  for (const x of sides) {
    for (const z of sides) {
      g.box((x * W1) / 2, y - 0.04, z0 + (z * D) / 2, 0.12, 0.62, 0.12, {
        c: '#5a3a20',
        m: M.WOOD,
        ...b,
      });
      g.cone(
        [(x * W1) / 2, y + 0.57, z0 + (z * D) / 2],
        [(x * W1) / 2, y + 0.75, z0 + (z * D) / 2],
        0.06,
        { c: GOLD, m: M.METAL, ...b },
      );
    }
  }
  g.box(0, y + 0.08, z0 - 0.26, 0.56, 0.74, 0.54, { c: '#8a5c34', m: M.WOOD, ...b });
  g.box(0, y + 0.8, z0 - 0.26, 0.68, 0.06, 0.66, { c: '#5a3a20', m: M.WOOD, ...b });
  g.box(0, y + 0.3, z0 + 0.015, 0.18, 0.3, 0.02, { c: '#1c120b', ...b });
  g.cyl(0, y + 0.86, z0 - 0.26, 0.48, 0.02, 0.5, { c: WHITE, team: 1, m: M.TILE, s: 8, ...b });
  g.rod([0, y + 1.3, z0 - 0.26], [0, y + 1.82, z0 - 0.26], 0.018, { c: GOLD, ...b });
  g.flag(0, y + 1.8, z0 - 0.26, 0.6, 0.26, b);
  for (const [x, z, r] of [
    [0.42, 0.5, 0.4],
    [-0.42, 0.5, -0.3],
    [0.44, 0.06, 1.57],
    [-0.44, 0.06, -1.57],
    [0, 0.52, 0],
  ]) {
    g.at(
      x,
      y + 0.08,
      z0 + z,
      (k) => human(k, { still: 1, weapon: 'bow', helm: 'spike', helmC: GOLD }),
      { s: p, ry: r, ...b },
    );
  }
}

// ---------------------------------------------------------------- river and sea
export function croc(g, p) {
  const S = new Sculpt({ bob: 0.012, sig: 0.035 });
  const sk = {
    base: '#59633a',
    belly: '#c4b684',
    dark: '#2c331c',
    limb: '#4c5530',
    pat: 'bands',
    freq: 11,
    amt: 0.65,
    mottle: 0.8,
  };
  const tail = S.rig([A.TAIL, 0, 0.3, -0.66, 1.5]);
  const neck = S.rig([A.NECK, 0, 0.33, 0.62, 0.35]);
  const jaw = S.rig(null, [A.NECK, 0, 0.33, 0.62, 0.35]);
  const ax = () => 0.3;
  S.chain(
    [
      [0, 0.31, -0.78, 0.15, 0.12],
      [0, 0.33, -0.42, 0.24, 0.17],
      [0, 0.34, 0.0, 0.28, 0.19],
      [0, 0.33, 0.38, 0.23, 0.165],
      [0, 0.33, 0.68, 0.16, 0.125],
    ],
    { k: 0.06, tag: 'body' },
  )
    .chain(
      [
        [0, 0.31, -0.68, 0.16, 0.13],
        [0, 0.27, -1.08, 0.1, 0.12],
        [0, 0.22, -1.55, 0.045, 0.09],
        [0, 0.2, -2.1, 0.01, 0.03],
      ],
      { k: 0.06, rig: tail, wa: [0, 1], tag: 'tail' },
    )
    .chain(
      [
        [0, 0.33, 0.62, 0.17, 0.13],
        [0, 0.35, 0.82, 0.14, 0.11],
      ],
      { k: 0.05, rig: neck, wa: [0.2, 1], tag: 'neck' },
    );
  for (const [z, f] of [
    [-0.46, 0],
    [0.4, 1],
  ]) {
    const R = S.rig(null, [f ? A.LEGR : A.LEGL, 0.22, 0.32, z, 0.8], true);
    S.rigs[R].leg = 1;
    const d = f ? 1 : -1;
    S.chain(
      [
        [0.17, 0.32, z, 0.085, 0.11],
        [0.34, 0.33, z + d * 0.03, 0.06, 0.075],
        [0.42, 0.22, z - d * 0.03, 0.048, 0.055],
      ],
      { k: 0.05, rig: R, wb: [0.5, 1], tag: 'body' },
    ).chain(
      [
        [0.42, 0.22, z - d * 0.03, 0.048, 0.055],
        [0.46, 0.1, z + 0.02, 0.034, 0.038],
        [0.48, 0.035, z + 0.06, 0.04, 0.028],
      ],
      { k: 0.02, rig: R, wb: 1, tag: 'foot' },
    );
    for (const q of [-1, -0.35, 0.35, 1]) {
      S.seg(
        [0.48, 0.03, z + 0.06],
        [0.48 + q * 0.075, 0.02, z + 0.17 - Math.abs(q) * 0.03],
        0.022,
        0.012,
        { k: 0.012, rig: R, wb: 1, tag: 'foot' },
      );
    }
  }
  let W;
  let H;
  const N1 = { a: [A.NECK, 0, 0.33, 0.62, 0.35], bob: 0.012 };
  S.in(0.36, 0.86, 0.02, 1, () => {
    H = head(S, neck, jaw, HEAD.croc, sk);
    W = H.W;
  });
  S.rigs[jaw].a = [A.JAW, ...W(H.jaw), HEAD.croc.line ? 0 : 1];
  sk.FI = H.paint;
  const J1 = { a: S.rigs[jaw].a, b: S.rigs[jaw].b, bob: N1.bob };
  const P = hide(sk);
  S.mesh(g, [[0.65], [-0.02, 0.7], [-2.15, 0.78]], 0.0315, P, { m: M.SKIN });
  S.mesh(g, [[0.3], [0.05, 0.65], [0.768, 1.7]], 0.0165, P, { m: M.SKIN });
  H.deco(g, N1, J1);
  for (let i = 0; i < 16; i++) {
    const z = 0.5 - i * 0.15;
    if (z < 0.3 && z > -0.3) {
      continue;
    }
    const p = [0, S.top(z), z];
    horn(
      g,
      [
        [0.05 * Math.min(1, (z + 1.9) * 0.8), p[1] - 0.015, z + 0.03],
        [0.055 * Math.min(1, (z + 1.9) * 0.8), p[1] + 0.05, z - 0.03],
      ],
      0.032,
      { c: '#4a5230', tip: '#7a8050', n: 1, flat: 1.6, pin: S.pin(p) },
    );
  }
  const t = S.top(0.0);
  drape(g, S, {
    y: 0.32,
    z0: -0.24,
    z1: 0.22,
    off: 0.05,
    drop: 0.02,
    team: 1,
    trim: BRONZE,
    arc: 1.35,
    nz: 5,
  });
  g.tube(
    [
      [0, t + 0.15, -0.17, 0.09, 0.025],
      [0, t + 0.09, -0.13, 0.12, 0.04],
      [0, t + 0.07, 0.02, 0.11, 0.035],
      [0, t + 0.13, 0.14, 0.05, 0.03],
    ],
    { c: LEATHER, s: 8, bob: 0.012 },
  );
  for (const z of [-0.24, 0.2]) {
    band(g, S, [0, 0.3, z], [0, 0, 1], 0.04, { off: 0.055, n: 20, pin: { bob: 0.012 } });
  }
  g.at(
    0,
    t - 0.2 * p,
    0,
    (k) =>
      human(k, {
        seated: 1,
        reins: 1,
        wide: 0.8,
        weapon: 'spear',
        len: 0.95,
        armour: '#7d6a4c',
        helm: 'horn',
      }),
    { s: p, bob: 0.012 },
  );
}

export function plesio(g, p) {
  const S = new Sculpt({ bob: 0, sig: 0.05 });
  const sk = {
    base: '#4b6a74',
    belly: '#d3dacb',
    dark: '#172730',
    back: '#26404a',
    limb: '#33474f',
    pat: 'spots',
    freq: 7,
    amt: 0.7,
    mottle: 0.8,
  };
  const tail = S.rig([A.TAIL, 0, 0.1, -0.72]);
  const neck = S.rig([A.NECK, 0, 0.2, 0.5, 0.55]);
  const jaw = S.rig(null, [A.NECK, 0, 0.2, 0.5, 0.55]);
  S.chain(
    [
      [0, 0.08, -0.86, 0.13, 0.11],
      [0, 0.15, -0.45, 0.34, 0.22],
      [0, 0.19, 0.02, 0.43, 0.27],
      [0, 0.19, 0.42, 0.3, 0.21],
      [0, 0.26, 0.66, 0.17, 0.15],
    ],
    { k: 0.09, tag: 'body' },
  )
    .chain(
      [
        [0, 0.09, -0.78, 0.15, 0.12],
        [0, 0.05, -1.12, 0.08, 0.07],
        [0, 0.03, -1.5, 0.015, 0.02],
      ],
      { k: 0.08, rig: tail, wa: [0, 1], tag: 'tail' },
    )
    .chain(
      [
        [0, 0.24, 0.56, 0.2, 0.17],
        [0, 0.42, 0.84, 0.125, 0.125],
        [0, 0.78, 0.98, 0.092, 0.1],
        [0, 1.18, 0.95, 0.078, 0.085],
        [0, 1.5, 0.94, 0.07, 0.078],
        [0, 1.62, 1.02, 0.07, 0.072],
      ],
      { k: 0.09, rig: neck, wa: [0.1, 1], tag: 'neck', n: 5 },
    );
  for (const [z, l, q] of [
    [0.32, 0.78, 1],
    [-0.46, 0.64, 0.9],
  ]) {
    const R = S.rig([A.OAR, 0.3, 0.1, z], null, true);
    S.chain(
      [
        [0.26, 0.1, z, 0.13, 0.06],
        [0.26 + l * 0.4, 0.05, z - 0.06, 0.13 * q, 0.04],
        [0.26 + l * 0.75, 0.0, z - 0.17, 0.1 * q, 0.03],
        [0.26 + l, -0.03, z - 0.3, 0.035, 0.018],
      ].map(([x, y, zz, a, b]) => [x, y, zz, a, b]),
      { k: 0.05, rig: R, wa: [0.5, 1], tag: 'foot' },
    );
  }
  let W;
  let H;
  const N1 = { a: [A.NECK, 0, 0.2, 0.5, 0.55] };
  S.in(1.64, 1.05, 0.16, 1.05, () => {
    H = head(S, neck, jaw, HEAD.plesio, sk);
    W = H.W;
  });
  S.rigs[jaw].a = [A.JAW, ...W(H.jaw), HEAD.plesio.line ? 0 : 1];
  sk.FI = H.paint;
  const J1 = { a: S.rigs[jaw].a, b: S.rigs[jaw].b, bob: N1.bob };
  const P = hide(sk);
  S.mesh(g, [[1.12], [-0.2, 1.0], [-1.55, 1.2]], 0.0406, P, { m: M.SKIN });
  S.mesh(g, [[0.3], [0.97, 1.9], [0.7, 1.5]], 0.0175, P, { m: M.SKIN });
  H.deco(g, N1, J1);
  const t = S.top(0);
  drape(g, S, {
    y: 0.2,
    z0: -0.26,
    z1: 0.24,
    off: 0.035,
    drop: 0.0,
    team: 1,
    trim: GOLD,
    arc: 1.25,
    nz: 5,
  });
  g.tube(
    [
      [0, t + 0.15, -0.17, 0.09, 0.025],
      [0, t + 0.09, -0.13, 0.12, 0.04],
      [0, t + 0.06, 0.02, 0.11, 0.035],
      [0, t + 0.12, 0.14, 0.05, 0.03],
    ],
    { c: LEATHER, s: 8 },
  );
  g.at(
    0,
    t - 0.2 * p,
    0,
    (k) =>
      human(k, {
        seated: 1,
        wide: 1,
        weapon: 'lance',
        len: 1.1,
        pennant: 1,
        hood: '#2d4034',
        cape: true,
      }),
    { s: p },
  );
}

// ---------------------------------------------------------------- flyers
// Membrane wings on a long fourth finger: grid across the span, flexing at the wrist
export function ptero(g, o) {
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
      const sk = {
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
      let W;
      let H;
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
        const anim = (i) => (i <= wrist ? { a: sh } : { a: wr, b: sh });
        const cell = (a, b) => {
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
        for (const [i0, i1, an] of [
          [0, wrist, { a: sh }],
          [wrist, n, { a: wr, b: sh }],
        ]) {
          const Gd = [];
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
        const tb = (a, b, r0, r1, an) =>
          k.tube(
            lead.slice(a, b + 1).map((p, i, q) => {
              const t = i / (q.length - 1);
              const r = r0 + (r1 - r0) * t;
              return [s * p[0], p[1], p[2], r, r];
            }),
            {
              s: 7,
              m,
              c: (t, a2) => mix(shade(o.base, 0.75), o.base, 0.5 + 0.5 * Math.cos(a2)),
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
        void anim;
      }
      o.dress?.(k, S, W, { a: pv });
    },
    { s: s0 },
  );
}

// ---------------------------------------------------------------- the bone tyrant's skull
export function skull(g, N, c) {
  const S = new Sculpt({ bob: BOB });
  const up = S.rig(N);
  const jw = S.rig([A.JAW, 0, -0.06, -0.08, 1.2], N);
  const n = { a: N, bob: BOB };
  const j = { a: S.rigs[jw].a, b: N, bob: BOB };
  const W = (p) => p;
  W.s = 1;
  S.def = { rig: up, wa: 1, tag: 'head' };
  S.ell([0, 0.05, -0.06], [0.16, 0.15, 0.15], { k: 0.05 })
    .chain(
      [
        [0, 0.09, 0.04, 0.135, 0.13],
        [0, 0.085, 0.2, 0.1, 0.115],
        [0, 0.07, 0.38, 0.088, 0.1],
        [0, 0.035, 0.56, 0.07, 0.075],
      ],
      { k: 0.03, sq: 1 },
    )
    .chain(
      [
        [0.1, 0.19, -0.08, 0.03, 0.028],
        [0.14, 0.2, 0.04, 0.036, 0.03],
        [0.09, 0.185, 0.2, 0.02, 0.02],
      ],
      { k: 0.02 },
    )
    .chain(
      [
        [0.125, -0.07, -0.08, 0.025, 0.03],
        [0.14, -0.05, 0.04, 0.022, 0.024],
        [0.1, -0.045, 0.28, 0.02, 0.026],
        [0.05, -0.035, 0.57, 0.02, 0.025],
      ],
      { k: 0.016 },
    )
    .ell([0.14, 0.1, 0.06], [0.06, 0.06, 0.058], { cut: 1, k: 0.014 })
    .ell([0.11, 0.06, 0.25], [0.05, 0.06, 0.075], { cut: 1, k: 0.014 })
    .ell([0.14, 0.05, -0.09], [0.04, 0.08, 0.04], { cut: 1, k: 0.014 })
    .ell([0.07, 0.085, 0.53], [0.03, 0.026, 0.04], { cut: 1, k: 0.01 });
  S.def = { rig: jw, wa: 1, wb: 1, tag: 'jaw' };
  S.chain(
    [
      [0.115, -0.1, -0.1, 0.025, 0.055],
      [0.105, -0.2, 0.06, 0.024, 0.055],
      [0.08, -0.29, 0.3, 0.024, 0.042],
      [0.03, -0.34, 0.52, 0.03, 0.036],
    ],
    { k: 0.02 },
  ).ell([0.11, -0.17, 0.0], [0.03, 0.035, 0.05], { cut: 1, k: 0.012 });
  const B = col(c);
  const D = col('#3a3224');
  S.mesh(
    g,
    [[0.26], [-0.45, 0.32], [-0.3, 0.75]],
    0.0175,
    (x, y, z, nx, ny, nz, sk, ao) =>
      mix(
        mix(B, shade(B, 0.6), noise(x * 14, y * 14, z * 14) * 0.6),
        D,
        smooth(0.75, 0.25, ao) * 0.9,
      ),
    { m: M.PLAIN },
  );
  teeth(
    g,
    W,
    [
      [0.105, -0.066, 0.1],
      [0.085, -0.058, 0.33],
      [0.03, -0.05, 0.59],
    ],
    11,
    0.07,
    -1,
    0.016,
    n,
    '#f3ead0',
  );
  teeth(
    g,
    W,
    [
      [0.085, -0.24, 0.14],
      [0.066, -0.27, 0.32],
      [0.025, -0.305, 0.51],
    ],
    9,
    0.055,
    1,
    0.014,
    j,
    '#f3ead0',
  );
  for (const s of sides) {
    g.ball(s * 0.105, 0.1, 0.06, 0.036, 0.036, 0.036, {
      c: '#8dff5a',
      m: M.GLOW,
      s: 7,
      k: 5,
      ...n,
    });
  }
}

export { rider, drape, horn, band, sheet, teeth };
