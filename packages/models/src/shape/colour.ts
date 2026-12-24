import * as THREE from 'three';
import type { Colour, Rgb } from './types.ts';

// Colours, in linear rgb.

const C = new THREE.Color();

export const col = (c: Colour): Rgb => {
  if (Array.isArray(c)) {
    return c;
  }
  C.set(c);
  return [C.r, C.g, C.b];
}; // linear rgb

export const mix = (a: Colour, b: Colour, t: number): Rgb => {
  const p = col(a);
  const q = col(b);
  return [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t];
};

export const shade = (a: Colour, k: number): Rgb => col(a).map((v) => Math.min(1, v * k));
