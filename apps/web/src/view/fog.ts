// What has never been seen is black, what is out of sight now is dim. Changes fade in.
import { U as UNI } from '@tyrants/models';
import type { Player } from '@tyrants/sim';
import * as THREE from 'three';

/** v, or the end of the fade when it is as good as there. */
const near = (v: number, end: number): number => (Math.abs(end - v) < 0.004 ? end : v);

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
    let fades = false;
    for (let i = 0; i < n; i++) {
      const E = all || e[i] ? 1 : 0;
      const L = all || v[i] ? 1 : 0;
      const g = G[i * 2];
      const h = G[i * 2 + 1];
      // most of a large map stays as it is
      if (g === E && h === L) {
        continue;
      }
      fades = true;
      G[i * 2] = near(g + (E - g) * k, E);
      G[i * 2 + 1] = near(h + (L - h) * k, L);
      a[i * 4] = G[i * 2] * 255;
      a[i * 4 + 1] = G[i * 2 + 1] * 255;
    }
    if (fades) {
      this.t.needsUpdate = true;
    }
  }
}
