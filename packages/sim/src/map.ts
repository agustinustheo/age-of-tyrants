// Seeded random map generation. Pure data, no rendering.
import { cos, hypot, sin, sq } from './exact.js';

export function rng(seed) {
  let s = seed >>> 0 || 1;
  const next = () => {
    s |= 0;
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next.at = (v) => (v === undefined ? s : (s = v));
  return next; // read or set where the sequence has got to
}

export function noise2(seed) {
  const h = (x, y) => {
    let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1274126177);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  const sm = (t) => t * t * (3 - 2 * t);
  const n = (x, y) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const u = sm(x - xi);
    const v = sm(y - yi);
    return (
      (h(xi, yi) * (1 - u) + h(xi + 1, yi) * u) * (1 - v) +
      (h(xi, yi + 1) * (1 - u) + h(xi + 1, yi + 1) * u) * v
    );
  };
  return (x, y, o = 3) => {
    let s = 0;
    let a = 0.5;
    let t = 0;
    for (let i = 0; i < o; i++) {
      s += n(x, y) * a;
      t += a;
      a *= 0.5;
      x = x * 2.03 + 17;
      y = y * 2.03 + 31;
    }
    return s / t;
  };
}

export const TER = { GRASS: 0, DIRT: 1, SAND: 2, SHALLOW: 3, WATER: 4, FOREST: 5 };
export const WATER_Y = -0.2;

// Returns { N, ter, hgt, starts, things:[{t:'tree'|..., x, z, owner?}] }
export function generateMap(kind, N, nPlayers, seed) {
  const R = rng(seed);
  const F = noise2(seed & 0xffff);
  const G = noise2((seed >>> 3) + 77);
  const ter = new Uint8Array(N * N);
  const used = new Uint8Array(N * N);
  const things = [];
  const id = (x, z) => z * N + x;
  const inb = (x, z) => x >= 0 && z >= 0 && x < N && z < N;
  const c = N / 2;
  const spin = R() * Math.PI * 2;

  // player starts on a ring
  const starts = [];
  const ring = N * (kind === 'isles' ? 0.335 : 0.345);
  for (let i = 0; i < nPlayers; i++) {
    let a = spin + (i / nPlayers) * Math.PI * 2;
    if (kind === 'river') {
      // keep starts off the river line, which runs along angle `spin`
      const side = i % 2 ? 1 : -1;
      const k = Math.floor(i / 2);
      const n = Math.ceil(nPlayers / 2);
      a = spin + (side * Math.PI) / 2 + (n > 1 ? (k / (n - 1) - 0.5) * 1.5 : (R() - 0.5) * 0.5);
    }
    starts.push({ x: Math.round(c + cos(a) * ring), z: Math.round(c + sin(a) * ring) });
  }
  const startD = (x, z) => {
    let m = 1e9;
    for (const s of starts) {
      m = Math.min(m, hypot(x - s.x, z - s.z));
    }
    return m;
  };

  // land and water
  const extra = [];
  if (kind === 'isles') {
    extra.push({ x: c, z: c, r: N * 0.1 });
    for (let i = 0; i < nPlayers; i++) {
      const a = spin + ((i + 0.5) / nPlayers) * Math.PI * 2;
      extra.push({ x: c + cos(a) * N * 0.36, z: c + sin(a) * N * 0.36, r: N * 0.06 });
    }
  }
  const oases = [];
  if (kind === 'dunes') {
    for (let i = 0; i < 3 + nPlayers; i++) {
      for (let k = 0; k < 30; k++) {
        const x = N * (0.12 + R() * 0.76);
        const z = N * (0.12 + R() * 0.76);
        if (startD(x, z) > 17 && oases.every((o) => hypot(o.x - x, o.z - z) > 18)) {
          oases.push({ x, z, r: 3 + R() * 2.4 });
          break;
        }
      }
    }
  }
  for (let z = 0; z < N; z++) {
    for (let x = 0; x < N; x++) {
      const i = id(x, z);
      const n = F(x * 0.07, z * 0.07, 3) - 0.5;
      const sd = startD(x, z);
      const edge = Math.min(x, z, N - 1 - x, N - 1 - z);
      let w = 1; // signed distance-ish to water, in tiles: <0 water
      if (kind === 'isles') {
        w = N * 0.185 - sd + n * 11;
        for (const e of extra) {
          w = Math.max(w, e.r - hypot(x - e.x, z - e.z) + n * 8);
        }
        w = Math.min(w, edge - 3 + n * 4);
      } else if (kind === 'river') {
        const dx = x - c;
        const dz = z - c;
        const along = dx * cos(spin) + dz * sin(spin);
        const across = -dx * sin(spin) + dz * cos(spin);
        const bend = sin(along * 0.075 + seed) * 6;
        w = Math.abs(across - bend) - 5.4 + n * 3;
        if (w < 0) {
          const f = Math.abs(((along + N) % 34) - 17);
          if (f < 3.4) {
            ter[i] = TER.SHALLOW;
            continue;
          }
        }
      } else if (kind === 'fjord') {
        w = hypot(x - c, z - c) - N * 0.185 + n * 22;
        if (sd < 13) {
          w = Math.max(w, 3);
        }
      } else if (kind === 'dunes') {
        w = 9;
        for (const o of oases) {
          w = Math.min(w, hypot(x - o.x, z - o.z) - o.r + n * 3);
        }
      } else {
        // plains: two ponds at most
        w = 9;
        const p = F(x * 0.045 + 90, z * 0.045 + 12, 2);
        if (sd > 20) {
          w = (0.79 - p) * 40;
        }
      }
      if (w < -1.2) {
        ter[i] = TER.WATER;
      } else if (w < 0) {
        ter[i] = TER.SHALLOW;
      } else if (w < 1.3) {
        ter[i] = TER.SAND;
      } else {
        ter[i] = G(x * 0.09, z * 0.09, 3) > 0.62 ? TER.DIRT : TER.GRASS;
      }
    }
  }
  // tidy lone shallow rim: shallows next to land act as shore; deep keeps ships in
  const isLand = (i) => ter[i] !== TER.WATER && ter[i] !== TER.SHALLOW;

  // heights on vertices
  const V = N + 1;
  const hgt = new Float32Array(V * V);
  for (let z = 0; z < V; z++) {
    for (let x = 0; x < V; x++) {
      let s = 0;
      let k = 0;
      let land = 1;
      for (const [a, b] of [
        [x - 1, z - 1],
        [x, z - 1],
        [x - 1, z],
        [x, z],
      ]) {
        if (inb(a, b)) {
          const t = ter[id(a, b)];
          s += t === TER.WATER ? -1.15 : t === TER.SHALLOW ? -0.3 : 0;
          k++;
          if (t >= 2 && t <= 4) {
            land = 0;
          }
        }
      }
      let h = s / k;
      if (land) {
        const sd = startD(x, z);
        const flat = Math.min(1, Math.max(0, (sd - 9) / 9));
        let wd = 6;
        for (let r = 1; r < 6 && wd === 6; r++) {
          for (const [a, b] of [
            [r, 0],
            [-r, 0],
            [0, r],
            [0, -r],
            [r, r],
            [-r, -r],
            [r, -r],
            [-r, r],
          ]) {
            if (inb(x + a, z + b) && !isLand(id(x + a, z + b))) {
              wd = r;
              break;
            }
          }
        }
        const e =
          Math.max(0, F(x * 0.055 + 40, z * 0.055 + 7, 3) - 0.5) * (kind === 'dunes' ? 9 : 7.5);
        h += Math.min(e, 2.4) * flat * Math.min(1, (wd - 1) / 5);
      }
      hgt[z * V + x] = h;
    }
  }

  const free = (x, z, m = 0) => {
    for (let b = -m; b <= m; b++) {
      for (let a = -m; a <= m; a++) {
        if (!inb(x + a, z + b)) {
          return false;
        }
        const i = id(x + a, z + b);
        if (used[i] || !isLand(i)) {
          return false;
        }
      }
    }
    return true;
  };
  const put = (t, x, z, o = {}) => {
    used[id(x, z)] = 1;
    things.push({ t, x, z, ...o });
  };
  const blob = (t, x, z, n) => {
    // compact cluster grown tile by tile
    const open = [[x, z]];
    let k = 0;
    while (open.length && k < n) {
      const [a, b] = open.splice(Math.floor(R() * Math.min(open.length, 3)), 1)[0];
      if (!inb(a, b) || !free(a, b)) {
        continue;
      }
      put(t, a, b);
      k++;
      open.push([a + 1, b], [a, b + 1], [a - 1, b], [a, b - 1]);
    }
    return k;
  };
  const near = (s, r0, r1, m = 1) => {
    for (let k = 0; k < 220; k++) {
      const a = R() * Math.PI * 2;
      const r = r0 + R() * (r1 - r0) + k * 0.012;
      const x = Math.round(s.x + cos(a) * r);
      const z = Math.round(s.z + sin(a) * r);
      if (free(x, z, m) && inb(x - 3, z - 3) && inb(x + 3, z + 3)) {
        return [x, z];
      }
    }
    return null;
  };

  // starting bases: same package for everyone
  starts.forEach((s, p) => {
    for (let b = -5; b <= 5; b++) {
      for (let a = -5; a <= 5; a++) {
        if (inb(s.x + a, s.z + b)) {
          used[id(s.x + a, s.z + b)] = 1;
        }
      }
    }
    let q;
    if ((q = near(s, 8, 9.5))) {
      blob('berry', q[0], q[1], 6);
    }
    if ((q = near(s, 10, 13))) {
      blob('gold', q[0], q[1], 7);
    }
    if ((q = near(s, 11, 14))) {
      blob('stone', q[0], q[1], 5);
    }
    if ((q = near(s, 16, 20))) {
      blob('gold', q[0], q[1], 4);
    }
    if ((q = near(s, 17, 21))) {
      blob('stone', q[0], q[1], 4);
    }
    for (let i = 0; i < 4; i++) {
      if ((q = near(s, 6.2, 7.2, 0))) {
        things.push({ t: 'proto', x: q[0], z: q[1], owner: p + 1 });
      }
    }
    for (let i = 0; i < 2; i++) {
      if ((q = near(s, 14, 19))) {
        for (let k = 0; k < 2; k++) {
          things.push({ t: 'proto', x: q[0] + k, z: q[1] });
        }
      }
    }
    for (let i = 0; i < 2; i++) {
      if ((q = near(s, 13, 16))) {
        things.push({ t: 'pachy', x: q[0], z: q[1] });
      }
    }
    if ((q = near(s, 14, 18))) {
      for (let k = 0; k < 4; k++) {
        things.push({ t: 'dryo', x: q[0] + (k % 2), z: q[1] + (k >> 1) });
      }
    }
    for (let i = 0; i < 3; i++) {
      if ((q = near(s, 10, 13))) {
        blob('tree', q[0], q[1], kind === 'dunes' ? 26 : 34);
      }
    }
    for (let i = 0; i < 5; i++) {
      if ((q = near(s, 6.5, 8.5, 0))) {
        put('tree', q[0], q[1]);
      }
    }
  });

  // neutral resources
  const area = sq(N / 96);
  const anywhere = (minD, m = 1) => {
    for (let k = 0; k < 120; k++) {
      const x = 3 + Math.floor(R() * (N - 6));
      const z = 3 + Math.floor(R() * (N - 6));
      if (startD(x, z) > minD && free(x, z, m)) {
        return [x, z];
      }
    }
    return null;
  };
  const times = (n, f) => {
    for (let i = 0; i < Math.round(n * area); i++) {
      f();
    }
  };
  for (const e of extra) {
    const s = { x: Math.round(e.x), z: Math.round(e.z) };
    let q;
    for (let i = 0; i < 2; i++) {
      if ((q = near(s, 0, 4))) {
        blob('gold', q[0], q[1], 6);
      }
    }
    if ((q = near(s, 0, 5))) {
      blob('stone', q[0], q[1], 5);
    }
    if ((q = near(s, 0, 5))) {
      blob('tree', q[0], q[1], 18);
    }
  }
  times(kind === 'dunes' ? 8 : 4, () => {
    const q = anywhere(20);
    if (q) {
      blob('gold', q[0], q[1], 5);
    }
  });
  times(3, () => {
    const q = anywhere(20);
    if (q) {
      blob('stone', q[0], q[1], 4);
    }
  });
  times(2.5, () => {
    const q = anywhere(20);
    if (q) {
      blob('berry', q[0], q[1], 5);
    }
  });
  times(3, () => {
    const q = anywhere(20);
    if (q) {
      for (let k = 0; k < 4; k++) {
        things.push({ t: 'dryo', x: q[0] + (k % 2), z: q[1] + (k >> 1) });
      }
    }
  });
  if (kind !== 'isles') {
    times(4, () => {
      const q = anywhere(24);
      if (q) {
        for (let k = 0; k < 2; k++) {
          things.push({ t: 'wildRaptor', x: q[0] + k, z: q[1] });
        }
      }
    });
  }
  for (let k = 0, n = Math.min(5, 2 + nPlayers); k < n; k++) {
    const q = anywhere(kind === 'isles' ? 8 : 17);
    if (q) {
      things.push({ t: 'relic', x: q[0], z: q[1] });
    }
  }

  // forests from noise, keeping bases and centre lanes open
  const T0 = { plains: 0.625, river: 0.585, isles: 0.56, dunes: 0.7, fjord: 0.565 }[kind];
  for (let z = 1; z < N - 1; z++) {
    for (let x = 1; x < N - 1; x++) {
      const i = id(x, z);
      if (used[i] || !isLand(i) || (ter[i] === TER.SAND && kind !== 'dunes')) {
        continue;
      }
      const sd = startD(x, z);
      let n = G(x * 0.1 + 50, z * 0.1 + 50, 3);
      for (const o of oases) {
        const d = hypot(x - o.x, z - o.z) - o.r;
        if (d > 0 && d < 4) {
          n += 0.1 + R() * 0.12;
        }
      }
      if (sd < 13) {
        continue;
      }
      if (sd < 18) {
        n -= (18 - sd) * 0.025;
      }
      if (n > T0 && R() < 0.93) {
        put('tree', x, z);
      } else if (R() < 0.006) {
        put('tree', x, z);
      }
    }
  }
  // forest floor
  for (const t of things) {
    if (t.t === 'tree') {
      for (let b = -1; b <= 1; b++) {
        for (let a = -1; a <= 1; a++) {
          if (inb(t.x + a, t.z + b)) {
            const i = id(t.x + a, t.z + b);
            if (ter[i] === TER.GRASS || ter[i] === TER.DIRT) {
              ter[i] = TER.FOREST;
            }
          }
        }
      }
    }
  }
  // fish
  let deep = [];
  for (let z = 2; z < N - 2; z++) {
    for (let x = 2; x < N - 2; x++) {
      if (ter[id(x, z)] === TER.WATER) {
        deep.push([x, z]);
      }
    }
  }
  for (let k = 0, n = Math.min(deep.length / 26, 60 * area); k < n; k++) {
    const [x, z] = deep[Math.floor(R() * deep.length)];
    if (!used[id(x, z)] && ![1, -1].some((a) => used[id(x + a, z)] || used[id(x, z + a)])) {
      put('fish', x, z);
    }
  }
  return { N, ter, hgt, starts, things, kind, seed };
}
