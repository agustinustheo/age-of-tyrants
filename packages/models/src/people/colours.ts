// Dyes, metals and a few sums the bodies share.
import type { Vec } from '../shape/types.ts';

export const SKIN = '#c98f66';

export const STEEL = '#8f959b';

export const DARK = '#2b2a2c';

export const BRONZE = '#a8762f';

export const GOLD = '#d3a13a';

export const LEATHER = '#5a3a22';

export const WOOD = '#6b4526';

export const BONE = '#d9cfae';

export const WHITE = '#fff';

export const BLADE = '#cdd2d6';

export const TEAM = { c: WHITE, team: 1 };

export const TAU = 6.2832;

export const sin = Math.sin;

export const cos = Math.cos;

export const mid = (a: number, b: number, t: number): number => a + (b - a) * t;

export const along = (L: Vec, t: number): number => {
  t = Math.min(1, Math.max(0, t)) * (L.length - 1);
  const i = Math.min(L.length - 2, t | 0);
  return mid(L[i], L[i + 1], t - i);
};

export const around = (u: number, r: number, rz = r): [number, number] => [
  sin(u * TAU) * r,
  -cos(u * TAU) * rz,
]; // u = .5 is the front
