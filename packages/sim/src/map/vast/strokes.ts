// Lines that bend like water and wind do, and what they cut into the ground.
import { cos, hypot, sin } from '../../exact.ts';
import type { Random } from '../random.ts';
import type { Disc, Draft } from '../types.ts';

export interface Bends {
  /** How far it swings to each side, in radians. Above 1.5 it turns back on itself. */
  swing: number;
  /** Tiles from one bend to the next one on the same side. */
  long: number;
  /** Radians it turns altogether on 100 tiles. */
  turn?: number;
}

/**
 * A line of points one tile apart that winds as rivers do: its direction swings to and fro. It ends after `most` tiles, or
 * where `stop` says so. `width` gives half its width at every tile of the way.
 */
export function winding(
  R: Random,
  from: { x: number; z: number },
  heading: number,
  most: number,
  bends: Bends,
  width: (s: number) => number,
  stop: (x: number, z: number, s: number) => boolean,
  /** Where in a bend it starts. */
  phase = R() * Math.PI * 2,
): Disc[] {
  const out: Disc[] = [];
  const second = R() * Math.PI * 2;
  let { x, z } = from;
  for (let s = 0; s < most; s++) {
    if (stop(x, z, s)) {
      break;
    }
    out.push({ x, z, r: width(s) });
    // a second, slower swing makes no two bends the same
    const swing = bends.swing * (0.75 + 0.35 * sin((s / bends.long) * 2.3 + second));
    const a =
      heading + swing * sin((s / bends.long) * Math.PI * 2 + phase) + ((bends.turn ?? 0) * s) / 100;
    x += cos(a);
    z += sin(a);
  }
  return out;
}

/** Tiles from every tile to the edge of what was cut, below 0 inside, and which point of the line is closest. */
export class Cut {
  readonly N: number;
  readonly off: Float32Array;
  /** Number of the closest point, counted over all lines. */
  readonly near: Int32Array;
  private count = 0;
  /** Tiles beside a line up to which it is measured. */
  private readonly rim: number;

  constructor(N: number, rim = 7) {
    this.N = N;
    this.rim = rim;
    this.off = new Float32Array(N * N).fill(rim);
    this.near = new Int32Array(N * N).fill(-1);
  }

  /** Cuts a line. Returns the number of its first point. */
  line(points: readonly Disc[]): number {
    const { N, off, near, rim } = this;
    const first = this.count;
    points.forEach((p, k) => {
      const r = p.r + rim;
      for (let z = Math.max(0, Math.ceil(p.z - r)); z <= Math.min(N - 1, p.z + r); z++) {
        for (let x = Math.max(0, Math.ceil(p.x - r)); x <= Math.min(N - 1, p.x + r); x++) {
          const d = hypot(x - p.x, z - p.z) - p.r;
          const i = z * N + x;
          if (d < off[i]) {
            off[i] = d;
            near[i] = first + k;
          }
        }
      }
    });
    this.count += points.length;
    return first;
  }
}

/**
 * Noise from -0.5 to 0.5 for coasts. Plain noise follows a square lattice, which shows as straight coasts from north to
 * south: this one lies askew and bends. `from` is any number, for another coast each time.
 */
export function coastNoise(
  m: Draft,
  from: number,
): (x: number, z: number, scale: number, octaves: number) => number {
  const sway = (k: number) =>
    Float32Array.from({ length: m.N + 1 }, (_, i) => sin(i * 0.071 + from + k) * 7);
  const [a, b] = [sway(0), sway(2)];
  return (x, z, scale, octaves) => {
    const u = x * 0.82 - z * 0.57 + a[z];
    const v = x * 0.57 + z * 0.82 + b[x];
    return m.F(u * scale + from, v * scale, octaves) - 0.5;
  };
}
