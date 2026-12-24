import * as THREE from 'three';
import type { Picture } from '../paint/sheet.ts';
import { paintSkin } from '../paint/skin.ts';
import type { SkinTexture } from '../paint/textures.ts';
import { liveryTexture, skinTexture } from '../paint/textures.ts';
import type { ModelGeometry } from '../shape/geo.ts';

// What all models share: time, sun, clouds, fog of war, and the sheet people wear.

export const U = {
  uTime: { value: 0 },
  uFow: { value: null as THREE.Texture | null },
  uN: { value: 1 },
  uSun: { value: new THREE.Vector3(0.5, 0.7, 0.3) },
  uCloud: { value: 0 },
  uFowOn: { value: 0 },
  uFog: { value: new THREE.Color('#0d0b0a') },
  uSkin: { value: null as THREE.Texture | null },
  uSkO: { value: new THREE.Vector4() },
  uSkS: { value: new THREE.Vector4() },
  uSkR: { value: new THREE.Vector4() },
  uPpl: { value: null as THREE.Texture | null },
};

// the sheet people wear: handed over by a worker, or painted here the first time it is needed
export const wearLivery = (k: Picture): void => {
  U.uPpl.value ||= liveryTexture(k);
};

export const painted = (g: ModelGeometry): boolean => {
  if (g.userData.people === undefined) {
    const a = g.attributes.aX.array;
    g.userData.people = false;
    for (let i = 3; i < a.length; i += 4) {
      if (a[i] > 11.5) {
        g.userData.people = true;
        break;
      }
    }
  }
  return g.userData.people;
};

// paint a model's skin the first time it is shown
export const skinOf = (g: ModelGeometry): SkinTexture | undefined => {
  const u = g.userData;
  const paint = u.paint || (u.hide && paintSkin(u.hide));
  if (!u.skin && paint) {
    u.skin = skinTexture(paint);
    u.paint = u.hide = null;
  }
  return u.skin;
};
