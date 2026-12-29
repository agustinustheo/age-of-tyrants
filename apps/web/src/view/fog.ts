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
  /** Tiles still fading towards their target, so frames within the same tick skip untouched ones. */
  private readonly active: Int32Array;
  private activeLen = 0;
  private lastTick = -1;
  private lastAll = false;
  private lastVis: Uint8Array | null = null;
  private lastExp: Uint8Array | null = null;

  constructor(N: number) {
    UNI.uN.value = N;
    UNI.uFowOn.value = 1;
    this.a = new Uint8Array(N * N * 2);
    this.t = new THREE.DataTexture(this.a, N, N, THREE.RGFormat);
    this.t.unpackAlignment = 1;
    this.t.magFilter = this.t.minFilter = THREE.LinearFilter;
    UNI.uFow.value = this.t;
    this.f = new Float32Array(N * N * 2);
    this.active = new Int32Array(N * N);
  }

  /** k is how far to fade towards what the player sees now, 0 to 1. */
  update(p: Player, all: boolean, k: number, tick = -1): void {
    const G = this.f;
    const a = this.a;
    const v = p.vis;
    const e = p.exp;
    const active = this.active;
    const rescan =
      tick < 0 ||
      tick !== this.lastTick ||
      all !== this.lastAll ||
      v !== this.lastVis ||
      e !== this.lastExp;
    if (!rescan && !this.activeLen) {
      return;
    }
    const count = rescan ? G.length / 2 : this.activeLen;
    if (rescan) {
      this.lastTick = tick;
      this.lastAll = all;
      this.lastVis = v;
      this.lastExp = e;
    }
    let fades = false;
    let len = 0;
    for (let j = 0; j < count; j++) {
      const i = rescan ? j : active[j];
      const E = all || e[i] ? 1 : 0;
      const L = all || v[i] ? 1 : 0;
      const i2 = i * 2;
      const g = G[i2];
      const h = G[i2 + 1];
      if (g === E && h === L) {
        continue;
      }
      fades = true;
      const ng = near(g + (E - g) * k, E);
      const nh = near(h + (L - h) * k, L);
      G[i2] = ng;
      G[i2 + 1] = nh;
      a[i2] = ng * 255;
      a[i2 + 1] = nh * 255;
      if (ng !== E || nh !== L) {
        active[len++] = i;
      }
    }
    this.activeLen = len;
    if (fades) {
      this.t.needsUpdate = true;
    }
  }

  forceUpload(): void {
    this.t.needsUpdate = true;
  }

  dispose(): void {
    this.t.dispose();
    if (UNI.uFow.value === this.t) {
      UNI.uFow.value = null;
      UNI.uFowOn.value = 0;
    }
  }
}
