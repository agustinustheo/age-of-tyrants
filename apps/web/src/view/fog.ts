// What has never been seen is black, what is out of sight now is dim. Changes fade in.
import { U as UNI } from '@tyrants/models';
import type { Player } from '@tyrants/sim';
import * as THREE from 'three';

export class Fog {
  private readonly a: Uint8Array<ArrayBuffer>;
  private readonly t: THREE.DataTexture;
  /** For each tile how far it has faded in: ever seen, and in sight. */
  private readonly f: Float32Array;

  constructor(N: number) {
    UNI.uN.value = N;
    UNI.uFowOn.value = 1;
    this.a = new Uint8Array(N * N * 4);
    this.t = new THREE.DataTexture(this.a, N, N, THREE.RGBAFormat);
    this.t.magFilter = this.t.minFilter = THREE.LinearFilter;
    UNI.uFow.value = this.t;
    this.f = new Float32Array(N * N * 2);
  }

  /** k is how far to fade towards what the player sees now, 0 to 1. */
  update(p: Player, all: boolean, k: number): void {
    const n = this.f.length / 2;
    const G = this.f;
    const a = this.a;
    const v = p.vis;
    const e = p.exp;
    for (let i = 0; i < n; i++) {
      const E = all || e[i] ? 1 : 0;
      const L = all || v[i] ? 1 : 0;
      G[i * 2] += (E - G[i * 2]) * k;
      G[i * 2 + 1] += (L - G[i * 2 + 1]) * k;
      a[i * 4] = G[i * 2] * 255;
      a[i * 4 + 1] = G[i * 2 + 1] * 255;
    }
    this.t.needsUpdate = true;
  }
}
