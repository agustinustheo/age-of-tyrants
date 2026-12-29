// Selection rings, outlines of buildings, and the shadows of flyers.
import * as THREE from 'three';
import { PPU, VIEW } from './projection.ts';

const MOST = 700;

/** One flat shape, drawn at many places in many colours. Begin, add and end every frame. */
export class Marks {
  private readonly m: THREE.InstancedMesh;
  private readonly at = new THREE.Matrix4();
  private readonly c = new THREE.Color();
  private n = 0;

  constructor(scene: THREE.Scene, geo: THREE.BufferGeometry, order: number) {
    this.m = new THREE.InstancedMesh(geo, material(), MOST);
    this.m.frustumCulled = false;
    this.m.renderOrder = order;
    this.m.count = 0;
    this.m.setColorAt(0, this.c);
    scene.add(this.m);
  }

  begin(): void {
    this.n = 0;
  }

  /** s is its size, or its width when d gives another depth. */
  add(x: number, y: number, z: number, s: number, color: string, d = s): void {
    if (this.n >= MOST) {
      return;
    }
    this.at.makeScale(s, 1, d);
    this.at.setPosition(x, y, z);
    this.m.setMatrixAt(this.n, this.at);
    this.m.setColorAt(this.n++, this.c.set(color));
  }

  end(): void {
    this.m.count = this.n;
    this.m.visible = this.n > 0;
    if (!this.n) return;
    this.m.instanceMatrix.needsUpdate = true;
    if (this.m.instanceColor) {
      this.m.instanceColor.needsUpdate = true;
    }
  }

  dispose(): void {
    this.m.removeFromParent();
    this.m.geometry.dispose();
    (this.m.material as THREE.Material).dispose();
    this.m.dispose();
  }
}

/** Pixels a line is wide, at least. Closer by it grows a little. */
const LINE = 2;

/**
 * Lines have the same width on the screen at every zoom. `into` is the way from a corner to the middle of the shape, 0
 * for a corner of the outer edge, and `fill` how solid it is.
 */
const material = () =>
  new THREE.ShaderMaterial({
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: false,
    depthTest: false,
    uniforms: { ...VIEW },
    vertexShader: `attribute vec3 into; varying vec4 vC; uniform float uZ;
    void main(){ vec3 s=vec3(length(instanceMatrix[0].xyz),1.,length(instanceMatrix[2].xyz)); float w=${LINE.toFixed(1)}*max(1.,sqrt(uZ))/(uZ*${PPU.toFixed(1)}); vC=vec4(instanceColor,into.z); vec3 p=position+vec3(into.x,0.,into.y)*w/s; gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(p,1.); }`,
    fragmentShader:
      'varying vec4 vC; void main(){ gl_FragColor=vec4(pow(vC.rgb,vec3(1./2.2)),vC.a); }',
  });

type Corner = readonly [x: number, z: number];

/** A shape on the ground: its edge as a line, and what is inside it. `into` turns a corner to the middle. */
function flat(
  corners: readonly Corner[],
  into: (c: Corner) => Corner,
  line: number,
  fill: number,
): THREE.BufferGeometry {
  const pos: number[] = [];
  const way: number[] = [];
  const idx: number[] = [];
  const n = corners.length;
  const put = ([x, z]: Corner, [a, b]: Corner, solid: number) => {
    pos.push(x, 0, z);
    way.push(a, b, solid);
  };
  if (line) {
    for (const c of corners) {
      put(c, [0, 0], line);
      put(c, into(c), line);
    }
    for (let i = 0; i < n; i++) {
      const [a, b] = [i * 2, ((i + 1) % n) * 2];
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  if (fill) {
    const from = pos.length / 3;
    for (const c of corners) {
      put(c, line ? into(c) : [0, 0], fill);
    }
    for (let i = 1; i < n - 1; i++) {
      idx.push(from, from + i, from + i + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('into', new THREE.Float32BufferAttribute(way, 3));
  g.setIndex(idx);
  return g;
}

const round = (n: number): Corner[] =>
  Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    return [Math.cos(a), Math.sin(a)];
  });
const SQUARE: readonly Corner[] = [
  [-0.5, -0.5],
  [0.5, -0.5],
  [0.5, 0.5],
  [-0.5, 0.5],
];
const inward = ([x, z]: Corner): Corner => [-x, -z];
const aside = ([x, z]: Corner): Corner => [-Math.sign(x), -Math.sign(z)];

/** Around a selected unit, a ring one tile in radius. */
export const ringMarks = (scene: THREE.Scene) =>
  new Marks(scene, flat(round(48), inward, 1, 0), 3.5);
/** Under a flyer. */
export const shadowMarks = (scene: THREE.Scene) =>
  new Marks(scene, flat(round(20), inward, 0, 0.34), 3.4);
/** Around a selected building. */
export const outlineMarks = (scene: THREE.Scene) =>
  new Marks(scene, flat(SQUARE, aside, 1, 0), 3.5);
/** Where a building would go, over everything that stands there. */
export const plotMarks = (scene: THREE.Scene) => new Marks(scene, flat(SQUARE, aside, 1, 0.2), 8.5);
