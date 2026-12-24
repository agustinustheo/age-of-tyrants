// The fixed isometric camera: every sprite is painted from it and every screen position is worked out with it.
import type { Rgb } from '@tyrants/models';
import * as THREE from 'three';

/** Sprite pixels per tile. */
export const PPU = 56;
const H = Math.SQRT1_2;
const SP = 0.5;
const CP = Math.sqrt(3) / 2;
/** Which way is right on the screen, up on the screen, and into it. */
export const RIGHT = [H, 0, -H] as const;
export const UP = [-SP * H, CP, -SP * H] as const;
export const FWD = [-CP * H, -SP, -CP * H] as const;
/** How far a shadow moves over the ground for each unit of height. */
export const SHX = H * 0.55 - 0.26;
export const SHZ = -H * 0.55 - 0.26;
export const SUN = new THREE.Vector3(-SHX, 1, -SHZ).normalize();
/** GLSL: from light to the colour on the screen. */
export const TOS =
  'vec3 toS(vec3 c){c=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14);return pow(clamp(c,0.,1.),vec3(1./2.2));}';

/** Size of the canvas, and zoom. All sprite shaders share them. */
export const VIEW = { uVP: { value: new THREE.Vector2(1, 1) }, uZ: { value: 1 } };

const srgb: Record<string, Rgb> = {};
/** A #rrggbb colour as the numbers the shaders take. */
export const rgbOf = (c: string): Rgb => {
  if (!srgb[c]) {
    const n = parseInt(c.slice(1), 16);
    srgb[c] = [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  }
  return srgb[c];
};
