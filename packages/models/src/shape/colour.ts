import * as THREE from 'three';
import type { Colour, Rgb } from './types.ts';

// Colours, in linear rgb.

const C = new THREE.Color();
const CACHE = new Map<string | number, Rgb>();

export const col = (c: Colour): Rgb => {
  if (Array.isArray(c)) return c;
  let rgb = CACHE.get(c);
  if (!rgb) {
    C.set(c);
    CACHE.set(c, (rgb = [C.r, C.g, C.b]));
  }
  return rgb;
}; // linear rgb

export const mix = (a: Colour, b: Colour, t: number): Rgb => {
  const p = col(a);
  const q = col(b);
  return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
};

export const shade = (a: Colour, k: number): Rgb => {
  const p = col(a);
  return [Math.min(1, p[0] * k), Math.min(1, p[1] * k), Math.min(1, p[2] * k)];
};

/** Encodes a linear 0..1 channel to an 8-bit sRGB value. */
export const srgbEnc = (v: number): number => {
  v = v <= 0 ? 0 : v >= 1 ? 1 : v;
  return (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055) * 255;
};
