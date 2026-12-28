// Gives back what a part of the picture holds on the graphics card, however deep its pieces are nested.
import { U as UNI } from '@tyrants/models';
import * as THREE from 'three';

export function letGo(part: THREE.Object3D): void {
  part.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    o.geometry.dispose();
    for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
      if (m instanceof THREE.ShaderMaterial) {
        for (const [k, u] of Object.entries(m.uniforms)) {
          if (!(k in UNI) && u.value instanceof THREE.Texture) u.value.dispose();
        }
      }
      m.dispose();
    }
    if (o instanceof THREE.InstancedMesh) o.dispose();
  });
}
