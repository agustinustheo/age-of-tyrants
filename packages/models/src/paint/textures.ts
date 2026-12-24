import * as THREE from 'three';
import type { Vec } from '../shape/types.ts';
import type { Picture } from './sheet.ts';
import type { SkinPicture } from './skin.ts';

// Painted pictures as textures.

export function liveryTexture(k: Picture): THREE.DataTexture {
  const t = new THREE.DataTexture(k.px, k.w, k.h, THREE.RGBAFormat);
  t.colorSpace = THREE.SRGBColorSpace;
  t.magFilter = THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

export interface SkinTexture {
  tx: THREE.DataTexture;
  o: THREE.Vector4;
  s: THREE.Vector4;
  r: THREE.Vector4;
}

// plain pixels to a texture and shader uniforms
export function skinTexture(k: SkinPicture): SkinTexture {
  const V = (a: Vec): THREE.Vector4 => new THREE.Vector4(...a);
  const tx = new THREE.DataTexture(k.px, k.w, k.h, THREE.RGBAFormat);
  tx.colorSpace = THREE.SRGBColorSpace;
  tx.magFilter = THREE.LinearFilter;
  tx.minFilter = THREE.LinearMipmapLinearFilter;
  tx.generateMipmaps = true;
  tx.anisotropy = 4;
  tx.needsUpdate = true;
  return { tx, o: V(k.o), s: V(k.s), r: V(k.r) };
}
