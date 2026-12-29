// Where the camera looks, and from screen to ground and back.
import type { Point, World } from '@tyrants/sim';
import { WATER_Y } from '@tyrants/sim';
import * as THREE from 'three';
import { FWD, PPU, RIGHT, UP, VIEW } from './projection.ts';
import type { View } from './view.ts';

const CAM_QUAT = new THREE.Quaternion().setFromRotationMatrix(
  new THREE.Matrix4().makeBasis(
    new THREE.Vector3(...RIGHT),
    new THREE.Vector3(...UP),
    new THREE.Vector3(-FWD[0], -FWD[1], -FWD[2]),
  ),
);

/** Moves the camera to where the view looks now. */
export function aimCamera(v: View, dt = 1 / 60): void {
  if (!Number.isFinite(v.zoom) || v.zoom <= 0) v.zoom = 1;
  const c = v.cam;
  const z = PPU * v.zoom;
  const w = v.w;
  const h = v.h;
  const sh = dt > 0 && v.shake > 0.01 ? v.shake : 0;
  v.shake *= Math.pow(0.84, dt * 60);
  VIEW.uZ.value = v.zoom;
  const snap = (a: number) => Math.round(a * z) / z;
  const a = snap(v.tx * RIGHT[0] + v.tz * RIGHT[2] + (sh ? (Math.random() - 0.5) * sh * 0.3 : 0));
  const b = snap(v.tx * UP[0] + v.tz * UP[2] + (sh ? (Math.random() - 0.5) * sh * 0.3 : 0));
  v.ca = a;
  v.cb = b;
  c.left = -(w / 2) / z;
  c.right = c.left + w / z;
  c.top = h / 2 / z;
  c.bottom = c.top - h / z;
  c.position.set(
    RIGHT[0] * a + UP[0] * b - FWD[0] * 300,
    RIGHT[1] * a + UP[1] * b - FWD[1] * 300,
    RIGHT[2] * a + UP[2] * b - FWD[2] * 300,
  );
  c.quaternion.copy(CAM_QUAT);
  c.updateProjectionMatrix();
  c.updateMatrixWorld();
  v.corners = [
    [0, 0],
    [w, 0],
    [w, h],
    [0, h],
  ].map(([p, q]) => {
    const g = flat(v, p, q, 0);
    return [g.x, g.z] as const;
  });
  const U = v.corners.map((k) => k[0] - k[1]);
  const V = v.corners.map((k) => k[0] + k[1]);
  v.u0 = Math.min(...U);
  v.u1 = Math.max(...U);
  v.v0 = Math.min(...V);
  v.v1 = Math.max(...V);
}

/** The point of the camera's plane under this pixel. */
export function ray(v: View, mx: number, my: number): [x: number, y: number, z: number] {
  const z = PPU * v.zoom;
  const a = v.ca + (mx - v.w / 2) / z;
  const b = v.cb - (my - v.h / 2) / z;
  return [RIGHT[0] * a + UP[0] * b, RIGHT[1] * a + UP[1] * b, RIGHT[2] * a + UP[2] * b];
}

/** Where this pixel meets height y. */
export function flat(v: View, mx: number, my: number, y: number): Point {
  const o = ray(v, mx, my);
  const t = (y - o[1]) / FWD[1];
  return { x: o[0] + FWD[0] * t, z: o[2] + FWD[2] * t };
}

/** Where this pixel meets the ground or the water. */
export function groundAt(v: View, world: World, mx: number, my: number): Point {
  let g = flat(v, mx, my, 0);
  for (let i = 0; i < 6; i++) {
    g = flat(v, mx, my, Math.max(WATER_Y, world.height(g.x, g.z)));
  }
  return g;
}

export function screenAt(v: View, x: number, y: number, z: number): [x: number, y: number] {
  const k = PPU * v.zoom;
  return [
    v.w / 2 + (x * RIGHT[0] + z * RIGHT[2] - v.ca) * k,
    v.h / 2 - (x * UP[0] + y * UP[1] + z * UP[2] - v.cb) * k,
  ];
}

/** Is this spot on the screen, or at most m tiles beside it? */
export function inView(v: View, x: number, z: number, m = 2): boolean {
  const a = x - z;
  const b = x + z;
  return a > v.u0 - m && a < v.u1 + m && b > v.v0 - m && b < v.v1 + m * 2;
}
