// Selection rings, outlines of buildings, and the shadows of flyers.
import * as THREE from 'three';

const MOST = 700;

/** One flat shape, drawn at many places in many colours. Begin, add and end every frame. */
export class Marks {
  private readonly m: THREE.InstancedMesh;
  private readonly at = new THREE.Matrix4();
  private readonly c = new THREE.Color();
  private n = 0;

  constructor(scene: THREE.Scene, geo: THREE.BufferGeometry, opacity: number, order: number) {
    this.m = new THREE.InstancedMesh(
      geo,
      new THREE.MeshBasicMaterial({
        transparent: true,
        opacity,
        depthWrite: false,
        depthTest: false,
        toneMapped: false,
      }),
      MOST,
    );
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
    this.m.instanceMatrix.needsUpdate = true;
    if (this.m.instanceColor) {
      this.m.instanceColor.needsUpdate = true;
    }
  }
}

const lying = <G extends THREE.BufferGeometry>(g: G): G => g.rotateX(-Math.PI / 2);
const square = (a: number) =>
  [
    [-a, -a],
    [a, -a],
    [a, a],
    [-a, a],
  ].map(([x, y]) => new THREE.Vector2(x, y));

/** Around a selected unit, a ring one tile in radius. */
export const ringMarks = (scene: THREE.Scene) =>
  new Marks(scene, lying(new THREE.RingGeometry(0.93, 1, 48)), 1, 3.5);
/** Under a flyer. */
export const shadowMarks = (scene: THREE.Scene) =>
  new Marks(scene, lying(new THREE.CircleGeometry(1, 20)), 0.34, 3.4);
/** Around a selected building. */
export function outlineMarks(scene: THREE.Scene): Marks {
  const shape = new THREE.Shape(square(0.5));
  shape.holes.push(new THREE.Path(square(0.485).reverse()));
  return new Marks(scene, lying(new THREE.ShapeGeometry(shape)), 1, 3.5);
}
