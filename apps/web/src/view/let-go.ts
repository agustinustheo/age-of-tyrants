// Gives back what a part of the picture holds on the graphics card, however deep its pieces are nested.
import * as THREE from 'three';

export function letGo(part: THREE.Object3D): void {
  part.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      const { geometry, material } = o as THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
      geometry.dispose();
      material.dispose();
    }
  });
}
