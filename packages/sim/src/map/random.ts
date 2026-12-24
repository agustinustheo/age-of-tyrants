// Chance and noise from a seed: the same everywhere, for every player.

export interface Random {
  /** 0 up to 1. */
  (): number;
  /** Reads where the sequence has got to, or sets it. */
  at(v?: number): number;
}
/** Smooth noise from 0 to 1. More octaves give finer detail. */
export type Noise = (x: number, y: number, octaves?: number) => number;

export function rng(seed: number): Random {
  let s = seed >>> 0 || 1;
  const next: Random = () => {
    s |= 0;
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next.at = (v) => (v === undefined ? s : (s = v));
  return next;
}

export function noise2(seed: number): Noise {
  const h = (x: number, y: number): number => {
    let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(seed, 1274126177);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  const sm = (t: number): number => t * t * (3 - 2 * t);
  const n = (x: number, y: number): number => {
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
