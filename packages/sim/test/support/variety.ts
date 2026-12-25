// How different two maps look: turned and mirrored so that they lie on each other as well as they can.
import { TER, type GameMap } from '../../src/index.ts';

type Turn = (x: number, z: number) => [number, number];
/** The eight ways to lay a square on itself, for places from -1 to 1. */
const TURNS: readonly Turn[] = [
  (x, z) => [x, z],
  (x, z) => [-z, x],
  (x, z) => [-x, -z],
  (x, z) => [z, -x],
  (x, z) => [-x, z],
  (x, z) => [z, x],
  (x, z) => [x, -z],
  (x, z) => [-z, -x],
];
const GRID = 48;

/** For each of 48 by 48 squares, whether it is water: deep or shallow. */
function water(m: GameMap): Uint8Array {
  const out = new Uint8Array(GRID * GRID);
  for (let z = 0; z < GRID; z++) {
    for (let x = 0; x < GRID; x++) {
      const at = (v: number) => Math.floor(((v + 0.5) / GRID) * m.N);
      const t = m.ter[at(z) * m.N + at(x)];
      out[z * GRID + x] = t === TER.SHALLOW || t === TER.WATER ? 1 : 0;
    }
  }
  return out;
}

/**
 * From 0, the same coasts, to 1, nothing in common: of all squares that are water on one map or the other, or land if
 * there is less of that, the share that only one of them has.
 */
export function coastsDiffer(a: GameMap, b: GameMap): number {
  const [p, q] = [water(a), water(b)];
  const wet = [...p, ...q].filter(Boolean).length / (2 * p.length);
  const kind = wet > 0.5 ? 0 : 1;
  return Math.min(
    ...TURNS.map((turn) => {
      let one = 0;
      let both = 0;
      for (let i = 0; i < p.length; i++) {
        const to = (v: number) => (2 * v + 1) / GRID - 1;
        const back = (v: number) => Math.round(((v + 1) * GRID - 1) / 2);
        const [x, z] = turn(to(i % GRID), to(Math.floor(i / GRID)));
        const [mine, other] = [p[i] === kind, q[back(z) * GRID + back(x)] === kind];
        one += mine !== other ? 1 : 0;
        both += mine && other ? 1 : 0;
      }
      return one + both ? one / (one + both) : 0;
    }),
  );
}

/** How far the starts of two maps lie apart, as a share of the side of the map, when each goes with the nearest. */
export function startsDiffer(a: GameMap, b: GameMap): number {
  const homes = (m: GameMap) => m.starts.map((s) => [(2 * s.x) / m.N - 1, (2 * s.z) / m.N - 1]);
  const [p, q] = [homes(a), homes(b)];
  return Math.min(
    ...TURNS.map((turn) => {
      const all = p.map(([x, z]) => {
        const [u, v] = turn(x, z);
        return Math.min(...q.map(([s, t]) => Math.hypot(s - u, t - v))) / 2;
      });
      return all.reduce((n, d) => n + d, 0) / all.length;
    }),
  );
}

/** How far the starts are from lying on one circle around the middle of the map: 0 is a perfect ring. */
export function offRing(m: GameMap): number {
  const d = m.starts.map((s) => Math.hypot(s.x - m.N / 2, s.z - m.N / 2) / m.N);
  return Math.max(...d) - Math.min(...d);
}

export const median = (list: readonly number[]): number =>
  [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];

/** Every map beside every other one. */
export function* pairs<T>(list: readonly T[]): Generator<[T, T]> {
  for (let i = 0; i < list.length; i++) {
    for (let k = i + 1; k < list.length; k++) {
      yield [list[i], list[k]];
    }
  }
}
