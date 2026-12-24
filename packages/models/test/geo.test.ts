import { Geo } from '../js/geo.js';

export function inverted(b) {
  const p = b.attributes.position.array;
  const n = b.attributes.normal.array;
  const I = b.index?.array || p.map((_, k) => k).slice(0, p.length / 3);
  let bad = 0;
  let t = 0;
  for (let f = 0; f < I.length; f += 3) {
    const [i, j, l] = [I[f] * 3, I[f + 1] * 3, I[f + 2] * 3];
    const u = [p[j] - p[i], p[j + 1] - p[i + 1], p[j + 2] - p[i + 2]];
    const v = [p[l] - p[i], p[l + 1] - p[i + 1], p[l + 2] - p[i + 2]];
    const c = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
    const m = [0, 1, 2].map((k) => n[i + k] + n[j + k] + n[l + k]);
    const d = c[0] * m[0] + c[1] * m[1] + c[2] * m[2];
    if (Math.hypot(...c) > 1e-7) {
      t++;
      if (d < 0) {
        bad++;
      }
    }
  }
  return [t, bad];
}

const T = {
  box: (g) => g.box(0, 0, 0, 1, 1, 1),
  ball: (g) => g.ball(0, 0, 0, 1, 2, 1),
  half: (g) => g.ball(0, 0, 0, 1, 1, 1, { half: 1 }),
  cone: (g) => g.cyl(0, 0, 0, 1, 0, 1),
  cyl: (g) => g.cyl(0, 0, 0, 1, 0.5, 1, { bot: 1 }),
  tz: (g) =>
    g.tube([
      [0, 0, 0, 0.2, 0.2],
      [0, 0, 1, 0.2, 0.2],
    ]),
  tzn: (g) =>
    g.tube([
      [0, 0, 0, 0.2, 0.2],
      [0, 0, -1, 0.2, 0.2],
    ]),
  ty: (g) =>
    g.tube([
      [0, 0, 0, 0.2, 0.2],
      [0, 1, 0, 0.2, 0.2],
    ]),
  tyn: (g) =>
    g.tube([
      [0, 0, 0, 0.2, 0.2],
      [0, -1, 0, 0.2, 0.2],
    ]),
  tx: (g) =>
    g.tube([
      [0, 0, 0, 0.2, 0.2],
      [1, 0, 0, 0.2, 0.2],
    ]),
  txn: (g) =>
    g.tube([
      [0, 0, 0, 0.2, 0.2],
      [-1, 0.2, 0, 0.2, 0.2],
    ]),
  mirror: (g) => g.at(0, 0, 0, (g) => g.box(0, 0, 0, 1, 1, 1), { ry: 1 }),
};

for (const k in T) {
  const g = new Geo();
  T[k](g);
  const [t, b] = inverted(g.build());
  if (b) {
    console.log(k, t, 'inverted', b);
  }
}
console.log('geo checked');
