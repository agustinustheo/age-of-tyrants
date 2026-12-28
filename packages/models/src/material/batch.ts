import * as THREE from 'three';
import { paintLivery } from '../paint/livery.ts';
import type { ModelGeometry } from '../shape/geo.ts';
import { painted, skinOf, U, wearLivery } from './uniforms.ts';

// One instanced batch per model. Rewritten each frame from the visible entities.
export class Batch {
  private readonly src: ModelGeometry;
  private readonly mat: THREE.Material;
  private readonly depth: THREE.Material | undefined;
  private readonly scene: THREE.Object3D;
  private readonly cast: boolean;
  /** Set by `alloc`, which the constructor calls. */
  mesh!: THREE.InstancedMesh;
  private iA!: THREE.InstancedBufferAttribute;
  private iT!: THREE.InstancedBufferAttribute;
  private iE!: THREE.InstancedBufferAttribute;
  /** How many there are, and how many fit. */
  n = 0;
  private cap = 0;

  constructor(
    geo: ModelGeometry,
    mat: THREE.Material,
    depth: THREE.Material | undefined,
    scene: THREE.Object3D,
    cap = 16,
    cast = true,
  ) {
    this.src = geo;
    this.mat = mat;
    this.depth = depth;
    this.scene = scene;
    this.cast = cast;
    this.alloc(cap);
  }

  alloc(cap: number): void {
    const g = new THREE.BufferGeometry();
    for (const k in this.src.attributes) {
      g.setAttribute(k, this.src.attributes[k]);
    }
    g.setIndex(this.src.index);
    g.boundingSphere = this.src.boundingSphere;
    const old = this.mesh as THREE.InstancedMesh | undefined;
    const A = (n: number): THREE.InstancedBufferAttribute => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * n), n);
      a.setUsage(THREE.DynamicDrawUsage);
      return a;
    };
    this.iA = A(4);
    this.iT = A(4);
    this.iE = A(2);
    g.setAttribute('iA', this.iA);
    g.setAttribute('iT', this.iT);
    g.setAttribute('iE', this.iE);
    const m = new THREE.InstancedMesh(g, this.mat, cap);
    m.customDepthMaterial = this.depth;
    m.castShadow = this.cast;
    m.receiveShadow = true;
    m.frustumCulled = false;
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    m.count = 0;
    if (!U.uPpl.value && painted(this.src)) {
      wearLivery(paintLivery());
    }
    const k = skinOf(this.src);
    if (k) {
      m.onBeforeRender = () => {
        U.uSkin.value = k.tx;
        U.uSkO.value.copy(k.o);
        U.uSkS.value.copy(k.s);
        U.uSkR.value.copy(k.r);
      };
    }
    if (old) {
      m.instanceMatrix.array.set(old.instanceMatrix.array);
      this.iA.array.set(old.geometry.attributes.iA.array);
      this.iT.array.set(old.geometry.attributes.iT.array);
      this.iE.array.set(old.geometry.attributes.iE.array);
      this.scene.remove(old);
      old.geometry.dispose();
      old.dispose();
    }
    this.cap = cap;
    this.mesh = m;
    this.scene.add(m);
  }

  begin(): void {
    this.n = 0;
  }

  // matrix elements directly: position, yaw, scale, optional roll (deaths) and pitch
  add(
    x: number,
    y: number,
    z: number,
    yaw: number,
    s: number,
    phase: number,
    move: number,
    atk: number,
    variant: number,
    tc: readonly number[],
    clip = 1e3,
    seed = 0,
    flash = 0,
    roll = 0,
    pitch = 0,
    sy = 1,
  ): void {
    if (this.n >= this.cap) {
      this.alloc(this.cap * 2);
    }
    const i = this.n++;
    const e = this.mesh.instanceMatrix.array;
    const o = i * 16;
    const c = Math.cos(yaw);
    const q = Math.sin(yaw);
    const cr = Math.cos(roll);
    const sr = Math.sin(roll);
    const cp = Math.cos(pitch);
    const sp = Math.sin(pitch);
    // R = Ry(yaw) * Rx(pitch) * Rz(roll)
    e[o] = (c * cr + q * sp * sr) * s;
    e[o + 1] = cp * sr * s;
    e[o + 2] = (-q * cr + c * sp * sr) * s;
    e[o + 3] = 0;
    e[o + 4] = (-c * sr + q * sp * cr) * s * sy;
    e[o + 5] = cp * cr * s * sy;
    e[o + 6] = (q * sr + c * sp * cr) * s * sy;
    e[o + 7] = 0;
    e[o + 8] = q * cp * s;
    e[o + 9] = -sp * s;
    e[o + 10] = c * cp * s;
    e[o + 11] = 0;
    e[o + 12] = x;
    e[o + 13] = y;
    e[o + 14] = z;
    e[o + 15] = 1;
    const a = this.iA.array;
    const t = this.iT.array;
    const k = i * 4;
    a[k] = phase;
    a[k + 1] = move;
    a[k + 2] = atk;
    a[k + 3] = variant;
    t[k] = tc[0];
    t[k + 1] = tc[1];
    t[k + 2] = tc[2];
    t[k + 3] = clip;
    this.iE.array[i * 2] = seed;
    this.iE.array[i * 2 + 1] = flash;
  }

  end(): void {
    const m = this.mesh;
    m.count = this.n;
    m.visible = this.n > 0;
    if (!this.n) {
      return;
    }
    for (const a of [m.instanceMatrix, this.iA, this.iT, this.iE]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, this.n * a.itemSize);
      a.needsUpdate = true;
    }
  }

  dispose(): void {
    this.scene.remove(this.mesh);
    this.mesh.geometry.dispose();
    this.mesh.dispose();
  }
}
