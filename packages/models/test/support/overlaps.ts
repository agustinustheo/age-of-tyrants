// Does anything people carry or wear pass through a body as they move? Poses a model with the shader's own animation
// code and looks for edges of one part that cut the surface of another. Also checks that people are one size
// everywhere: on foot, in a saddle and on a deck.
import { expect, test } from 'vitest';
import type { UnitModel } from '../../src/index.ts';
import { UNIT_MODELS, unitGeo } from '../../src/index.ts';
import { crossings } from './crossings.ts';
import { pose } from './pose.ts';

/** What must stay clear of what; '' is the mount. */
const PAIRS: [part: string, other: string][] = [
  ['gear', 'leg'],
  ['gear', 'trunk'],
  ['gear', 'skirt'],
  ['gear', 'head'],
  ['gear', 'arm'],
  ['gear', 'cape'],
  ['gear', 'shield'],
  ['gear', 'pack'],
  ['gear', ''],
  ['shield', 'leg'],
  ['shield', 'trunk'],
  ['shield', 'skirt'],
  ['shield', 'head'],
  ['shield', 'arm'],
  ['shield', 'hand'],
  ['shield', ''],
  ['cape', 'leg'],
  ['cape', 'skirt'],
  ['cape', ''],
  ['cloth', 'skin'],
  ['leg', 'skirt'],
  ['head', ''],
  ['arm', ''],
  ['gear', 'seat'],
  ['shield', 'seat'],
  ['cape', 'seat'],
  ['gear', 'hair'],
  ['gear', 'apron'],
  ['gear', 'mantle'],
  ['hair', 'arm'],
  ['hair', 'hand'],
  ['hair', 'pack'],
  ['hair', 'trunk'],
  ['hair', 'mantle'],
  ['hair', 'shield'],
  ['hair', 'skirt'],
  ['leg', 'apron'],
  ['apron', 'skirt'],
]; // a rider's tunic lies over the thighs, so seat and skirt may touch

/** The animal or ship itself. */
const BEAST = ['', 'skin', 'cloth'];
/** How far a trunk reaches from its middle. */
const TRUNK = 0.2117;

/** Triangles of each part, by person and part, and how many people there are. */
function partsOf(t: UnitModel): { parts: Partial<Record<string, number[]>>; people: number } {
  const g = unitGeo(t);
  const I = g.index?.array ?? [];
  const marks: [part: string, first: number][] = [['', 0], ...(g.userData.marks ?? [])];
  // each person aboard is judged alone, and against the animal or ship
  let people = 0;
  const owner = marks.map(([n]) => {
    if (n === 'leg' || n === 'seat') {
      people++;
    }
    return BEAST.includes(n) ? '' : people;
  });
  const parts: Partial<Record<string, number[]>> = {};
  let m = 0;
  for (let f = 0; f < I.length / 3; f++) {
    while (m + 1 < marks.length && I[f * 3] >= marks[m + 1][1]) {
      m++;
    }
    while (m > 0 && I[f * 3] < marks[m][1]) {
      m--;
    }
    (parts[owner[m] + marks[m][0]] ??= []).push(f);
    if (BEAST.includes(marks[m][0])) {
      (parts.beast ??= []).push(f);
    }
  }
  return { parts, people };
}

/** Standing, walking and hitting. */
const FRAMES: [name: string, phase: number, move: number, hit: number][] = [
  ['stand', 0, 0, 0],
  ...Array.from({ length: 8 }, (_, i): [string, number, number, number] => [
    `walk${i}`,
    (i / 8) * 6.2832,
    1,
    0,
  ]),
  ...Array.from({ length: 6 }, (_, i): [string, number, number, number] => [
    `hit${i}`,
    0,
    0,
    (i + 0.5) / 6,
  ]),
];

/** Tools of the villager, and poses of the one who fishes. */
const VARIANTS: Partial<Record<UnitModel, number[]>> = {
  villager: [1, 2, 3, 4, 5],
  villagerWoman: [1, 2, 3, 4, 5],
  fisher: [1, 2, 3, 4, 5, 6],
  fisherWoman: [1, 2, 3, 4, 5, 6],
};

function overlaps(t: UnitModel): string[] {
  const g = unitGeo(t);
  const I = g.index?.array ?? [];
  const { parts, people } = partsOf(t);
  const found = new Map<string, string>();
  for (const variant of VARIANTS[t] ?? [0]) {
    for (const [name, phase, move, hit] of FRAMES) {
      const P = pose(g, phase, move, hit, variant);
      for (let w = 1; w <= Math.max(1, people); w++) {
        for (const [a, b] of PAIRS) {
          const A = parts[a === 'cloth' ? a : w + a];
          const B = parts[b === 'skin' ? b : b ? w + b : 'beast'];
          if (!A || !B) {
            continue;
          }
          const [n, at] = crossings(P, I, A, B);
          const key = `${a} > ${b || 'mount'}`;
          if (n && !found.has(key)) {
            const place = at.map((v) => v.toFixed(2)).join(' ');
            found.set(key, `${key}: ${n} at ${place} in ${name}${variant || ''}`);
          }
        }
      }
    }
  }
  return [...found.values()];
}

/** How large each person is, against the usual size. */
function sizes(t: UnitModel): number[] {
  const g = unitGeo(t);
  const I = g.index?.array ?? [];
  const P = g.attributes.position.array;
  const { parts, people } = partsOf(t);
  return Array.from({ length: people }, (_, w) => {
    const V = (parts[`${w + 1}trunk`] ?? []).flatMap((f) => [0, 1, 2].map((e) => I[f * 3 + e] * 3));
    const c = [0, 1, 2].map((k) => V.reduce((sum, i) => sum + P[i + k], 0) / V.length);
    const far = (i: number) => Math.hypot(P[i] - c[0], P[i + 1] - c[1], P[i + 2] - c[2]);
    return Math.max(...V.map(far)) / TRUNK;
  });
}

/** Tests one part of all units, so that several files can share the work. */
export function nothingOverlaps(part: number, of: number): void {
  test.each(UNIT_MODELS.filter((_, i) => i % of === part))('%s', (t) => {
    expect(overlaps(t)).toEqual([]);
    if (t !== 'skeleton') {
      for (const size of sizes(t)) {
        expect(Math.abs(size - 1), 'a person who is not life size').toBeLessThanOrEqual(0.02);
      }
    }
  });
}
