// What stands on the ground: bases, resources, animals, forests and fish.
import { cos, hypot, sin, sq } from '../exact.ts';
import type { Point, Spot } from '../types.ts';
import { joined } from './land.ts';
import type { Draft, ResourceThing } from './types.ts';
import { inside, isLand, startDistance, TER } from './types.ts';

/** Is there free land here, with this many free tiles around it? */
export function free(m: Draft, x: number, z: number, gap = 0): boolean {
  for (let b = -gap; b <= gap; b++) {
    for (let a = -gap; a <= gap; a++) {
      if (!inside(m, x + a, z + b)) {
        return false;
      }
      const i = (z + b) * m.N + (x + a);
      if (m.used[i] || !isLand(m, i)) {
        return false;
      }
    }
  }
  return true;
}

function put(m: Draft, t: ResourceThing['t'], x: number, z: number): void {
  m.used[z * m.N + x] = 1;
  m.things.push({ t, x, z });
}

/** A compact cluster of n, grown tile by tile. */
export function blob(m: Draft, t: ResourceThing['t'], at: Spot, n: number): void {
  const open: Spot[] = [at];
  let k = 0;
  while (open.length && k < n) {
    const [a, b] = open.splice(Math.floor(m.R() * Math.min(open.length, 3)), 1)[0];
    if (!inside(m, a, b) || !free(m, a, b)) {
      continue;
    }
    put(m, t, a, b);
    k++;
    open.push([a + 1, b], [a, b + 1], [a - 1, b], [a, b - 1]);
  }
}

/** A free place between r0 and r1 tiles from s, a little further out with every miss. */
function near(m: Draft, s: Point, r0: number, r1: number, gap = 1): Spot | null {
  for (let k = 0; k < 220; k++) {
    const a = m.R() * Math.PI * 2;
    const r = r0 + m.R() * (r1 - r0) + k * 0.012;
    const x = Math.round(s.x + cos(a) * r);
    const z = Math.round(s.z + sin(a) * r);
    if (free(m, x, z, gap) && inside(m, x - 3, z - 3) && inside(m, x + 3, z + 3)) {
      return [x, z];
    }
  }
  return null;
}

/** A free place at least minD tiles from every start. */
function anywhere(m: Draft, minD: number): Spot | null {
  for (let k = 0; k < 120; k++) {
    const x = 3 + Math.floor(m.R() * (m.N - 6));
    const z = 3 + Math.floor(m.R() * (m.N - 6));
    if (startDistance(m, x, z) > minD && free(m, x, z, 1)) {
      return [x, z];
    }
  }
  return null;
}

/** How much larger this map is than the usual one for two opponents. */
const areaOf = (m: Draft): number => sq(m.N / 96);

/** The same package for everyone. */
export function placeBases(m: Draft): void {
  m.starts.forEach((s, p) => {
    for (let b = -5; b <= 5; b++) {
      for (let a = -5; a <= 5; a++) {
        if (inside(m, s.x + a, s.z + b)) {
          m.used[(s.z + b) * m.N + (s.x + a)] = 1;
        }
      }
    }
    let q: Spot | null;
    if ((q = near(m, s, 8, 9.5))) {
      blob(m, 'berry', q, 6);
    }
    if ((q = near(m, s, 10, 13))) {
      blob(m, 'gold', q, 7);
    }
    if ((q = near(m, s, 11, 14))) {
      blob(m, 'stone', q, 5);
    }
    if ((q = near(m, s, 16, 20))) {
      blob(m, 'gold', q, 4);
    }
    if ((q = near(m, s, 17, 21))) {
      blob(m, 'stone', q, 4);
    }
    for (let i = 0; i < 4; i++) {
      if ((q = near(m, s, 6.2, 7.2, 0))) {
        m.things.push({ t: 'proto', x: q[0], z: q[1], owner: p + 1 });
      }
    }
    for (let i = 0; i < 2; i++) {
      if ((q = near(m, s, 14, 19))) {
        for (let k = 0; k < 2; k++) {
          m.things.push({ t: 'proto', x: q[0] + k, z: q[1] });
        }
      }
    }
    for (let i = 0; i < 2; i++) {
      if ((q = near(m, s, 13, 16))) {
        m.things.push({ t: 'pachy', x: q[0], z: q[1] });
      }
    }
    if ((q = near(m, s, 14, 18))) {
      for (let k = 0; k < 4; k++) {
        m.things.push({ t: 'dryo', x: q[0] + (k % 2), z: q[1] + (k >> 1) });
      }
    }
    for (let i = 0; i < 3; i++) {
      if ((q = near(m, s, 10, 13))) {
        blob(m, 'tree', q, m.kind === 'dunes' ? 26 : 34);
      }
    }
    for (let i = 0; i < 5; i++) {
      if ((q = near(m, s, 6.5, 8.5, 0))) {
        put(m, 'tree', q[0], q[1]);
      }
    }
  });
}

/** Further out on the middle island of vast land. */
const SECOND_ROW = [
  ['gold', 8],
  ['stone', 6],
  ['berry', 6],
  ['tree', 20],
  ['tree', 20],
] as const;

/** What lies on the islands no one starts on, on a map with room to explore. */
export function placeIslands(m: Draft): void {
  m.extra.forEach((e, i) => {
    const s = { x: Math.round(e.x), z: Math.round(e.z) };
    const wanted: readonly (readonly [ResourceThing['t'], number, number])[] = [
      ['gold', 9, 4],
      ['gold', 8, 5],
      ['stone', 8, 5],
      ['berry', 6, 5],
      ['tree', 20, 6],
    ];
    if (m.kind === 'isles') {
      const q = near(m, s, 0, 3);
      if (q) {
        m.things.push({ t: 'relic', x: q[0], z: q[1] });
        m.used[q[1] * m.N + q[0]] = 1;
        // the big island in the middle is guarded
        for (let k = 0; i === 0 && k < 3; k++) {
          m.things.push({ t: 'wildRaptor', x: q[0] + 1 + (k % 2), z: q[1] + 1 + (k >> 1) });
        }
      }
    }
    for (const [t, n, r] of wanted) {
      const q = near(m, s, 0, r);
      if (q) {
        blob(m, t, q, n);
      }
    }
    // on vast land the middle one is large enough for a town
    if (m.vast && m.kind === 'isles' && i === 0) {
      for (const [t, n] of SECOND_ROW) {
        const q = near(m, s, 9, e.r - 2);
        if (q) {
          blob(m, t, q, n);
        }
      }
      const q = near(m, s, 9, e.r - 2);
      for (let k = 0; q && k < 4; k++) {
        m.things.push({ t: 'dryo', x: q[0] + (k % 2), z: q[1] + (k >> 1) });
      }
    }
  });
}

/** What nobody starts near. */
export function placeNeutral(m: Draft): void {
  const area = areaOf(m);
  // so many for each usual map of ground
  const times = (n: number, f: () => void) => {
    for (let i = 0; i < Math.round(n * area); i++) {
      f();
    }
  };
  for (const e of m.extra) {
    const s = { x: Math.round(e.x), z: Math.round(e.z) };
    let q: Spot | null;
    for (let i = 0; i < 2; i++) {
      if ((q = near(m, s, 0, 4))) {
        blob(m, 'gold', q, 6);
      }
    }
    if ((q = near(m, s, 0, 5))) {
      blob(m, 'stone', q, 5);
    }
    if ((q = near(m, s, 0, 5))) {
      blob(m, 'tree', q, 18);
    }
  }
  times(m.kind === 'dunes' ? 8 : 4, () => {
    const q = anywhere(m, 20);
    if (q) {
      blob(m, 'gold', q, 5);
    }
  });
  times(3, () => {
    const q = anywhere(m, 20);
    if (q) {
      blob(m, 'stone', q, 4);
    }
  });
  times(2.5, () => {
    const q = anywhere(m, 20);
    if (q) {
      blob(m, 'berry', q, 5);
    }
  });
  times(3, () => {
    const q = anywhere(m, 20);
    if (q) {
      for (let k = 0; k < 4; k++) {
        m.things.push({ t: 'dryo', x: q[0] + (k % 2), z: q[1] + (k >> 1) });
      }
    }
  });
  if (m.kind !== 'isles') {
    times(4, () => {
      const q = anywhere(m, 24);
      if (q) {
        for (let k = 0; k < 2; k++) {
          m.things.push({ t: 'wildRaptor', x: q[0] + k, z: q[1] });
        }
      }
    });
  }
  for (let k = 0, n = Math.min(5, 2 + m.players); k < n; k++) {
    const q = anywhere(m, m.kind === 'isles' ? 8 : 17);
    if (q) {
      m.things.push({ t: 'relic', x: q[0], z: q[1] });
    }
  }
}

/** Forests from noise, keeping bases and centre lanes open. */
export function placeForests(m: Draft): void {
  // islands of a wide map are apart from each other, so there is less ground for the trees, and least on joined ones
  const isles = m.wide ? (joined(m) ? 0.48 : 0.5) : 0.56;
  const T0 = { plains: 0.625, river: 0.585, isles, dunes: 0.7, fjord: 0.565 }[m.kind];
  for (let z = 1; z < m.N - 1; z++) {
    for (let x = 1; x < m.N - 1; x++) {
      const i = z * m.N + x;
      if (m.used[i] || !isLand(m, i) || (m.ter[i] === TER.SAND && m.kind !== 'dunes')) {
        continue;
      }
      const sd = startDistance(m, x, z);
      let n = m.G(x * 0.1 + 50, z * 0.1 + 50, 3);
      for (const o of m.oases) {
        const d = hypot(x - o.x, z - o.z) - o.r;
        if (d > 0 && d < 4) {
          n += 0.1 + m.R() * 0.12;
        }
      }
      if (sd < 13) {
        continue;
      }
      if (sd < 18) {
        n -= (18 - sd) * 0.025;
      }
      if (n > T0 && m.R() < 0.93) {
        put(m, 'tree', x, z);
      } else if (m.R() < 0.006) {
        put(m, 'tree', x, z);
      }
    }
  }

  for (const t of m.things) {
    if (t.t === 'tree') {
      for (let b = -1; b <= 1; b++) {
        for (let a = -1; a <= 1; a++) {
          if (inside(m, t.x + a, t.z + b)) {
            const i = (t.z + b) * m.N + (t.x + a);
            if (m.ter[i] === TER.GRASS || m.ter[i] === TER.DIRT) {
              m.ter[i] = TER.FOREST;
            }
          }
        }
      }
    }
  }
}

export function placeFish(m: Draft): void {
  const deep: Spot[] = [];
  for (let z = 2; z < m.N - 2; z++) {
    for (let x = 2; x < m.N - 2; x++) {
      if (m.ter[z * m.N + x] === TER.WATER) {
        deep.push([x, z]);
      }
    }
  }
  for (let k = 0, n = Math.min(deep.length / 26, 60 * areaOf(m)); k < n; k++) {
    const [x, z] = deep[Math.floor(m.R() * deep.length)];
    if (
      !m.used[z * m.N + x] &&
      ![1, -1].some((a) => m.used[z * m.N + (x + a)] || m.used[(z + a) * m.N + x])
    ) {
      put(m, 'fish', x, z);
    }
  }
}
