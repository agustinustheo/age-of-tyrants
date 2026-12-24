// Edges of triangle set A that cross triangles of set B, found through a grid of cells
export function crossings(
  P: Float64Array,
  I: ArrayLike<number>,
  A: readonly number[],
  B: readonly number[],
): [count: number, first: number[]] {
  const S = 0.06;
  const grid = new Map<number, number[]>();
  const key = (x: number, y: number, z: number) => (x + 512) * 1048576 + (y + 512) * 1024 + z + 512;
  const box = (L: number[]) =>
    [0, 1, 2].map((c) => [
      Math.floor(Math.min(...L.map((i) => P[i * 3 + c])) / S),
      Math.floor(Math.max(...L.map((i) => P[i * 3 + c])) / S),
    ]);
  const cells = (b: number[][], f: (key: number) => void) => {
    for (let x = b[0][0]; x <= b[0][1]; x++) {
      for (let y = b[1][0]; y <= b[1][1]; y++) {
        for (let z = b[2][0]; z <= b[2][1]; z++) {
          f(key(x, y, z));
        }
      }
    }
  };
  const lim = [0, 1, 2].map(() => [1e9, -1e9]);
  for (const f of A) {
    for (let e = 0; e < 3; e++) {
      for (let c = 0; c < 3; c++) {
        const v = P[I[f * 3 + e] * 3 + c];
        lim[c][0] = Math.min(lim[c][0], v);
        lim[c][1] = Math.max(lim[c][1], v);
      }
    }
  }
  for (const f of B) {
    const T = [I[f * 3], I[f * 3 + 1], I[f * 3 + 2]];
    const b = box(T);
    if (b.some(([lo, hi], c) => hi * S + S < lim[c][0] || lo * S > lim[c][1])) {
      continue;
    }
    cells(b, (k) => {
      let L = grid.get(k);
      if (!L) {
        grid.set(k, (L = []));
      }
      L.push(f);
    });
  }
  let n = 0;
  const at = [0, 0, 0];
  for (const f of A) {
    let hit = 0;
    for (let e = 0; e < 3 && !hit; e++) {
      const a = I[f * 3 + e];
      const b = I[f * 3 + ((e + 1) % 3)];
      const seen = new Set();
      const o = [P[a * 3], P[a * 3 + 1], P[a * 3 + 2]];
      const d = [P[b * 3] - o[0], P[b * 3 + 1] - o[1], P[b * 3 + 2] - o[2]];
      if (o[1] < -40) {
        break;
      }
      cells(box([a, b]), (k) => {
        for (const h of grid.get(k) || []) {
          if (seen.has(h)) {
            continue;
          }
          seen.add(h);
          const [i, j, l] = [I[h * 3] * 3, I[h * 3 + 1] * 3, I[h * 3 + 2] * 3];
          const u = [P[j] - P[i], P[j + 1] - P[i + 1], P[j + 2] - P[i + 2]];
          const v = [P[l] - P[i], P[l + 1] - P[i + 1], P[l + 2] - P[i + 2]];
          const p = [
            d[1] * v[2] - d[2] * v[1],
            d[2] * v[0] - d[0] * v[2],
            d[0] * v[1] - d[1] * v[0],
          ];
          const D = u[0] * p[0] + u[1] * p[1] + u[2] * p[2];
          if (Math.abs(D) < 1e-12) {
            continue;
          }
          const s = [o[0] - P[i], o[1] - P[i + 1], o[2] - P[i + 2]];
          const U = (s[0] * p[0] + s[1] * p[1] + s[2] * p[2]) / D;
          if (U < 0 || U > 1) {
            continue;
          }
          const q = [
            s[1] * u[2] - s[2] * u[1],
            s[2] * u[0] - s[0] * u[2],
            s[0] * u[1] - s[1] * u[0],
          ];
          const V = (d[0] * q[0] + d[1] * q[1] + d[2] * q[2]) / D;
          if (V < 0 || U + V > 1) {
            continue;
          }
          const t = (v[0] * q[0] + v[1] * q[1] + v[2] * q[2]) / D;
          if (t > 0 && t < 1) {
            hit = 1;
            if (!n) {
              for (let c = 0; c < 3; c++) {
                at[c] = o[c] + d[c] * t;
              }
            }
          }
        }
      });
    }
    n += hit;
  }
  return [n, at];
}
