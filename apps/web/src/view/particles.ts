// Dust, smoke, fire and sparks, and the lines of arrows and flags. Dithered to match the sprites.
import type { Rgb } from '@tyrants/models';
import { NOISE, U as UNI } from '@tyrants/models';
import * as THREE from 'three';
import { PPU, rgbOf, VIEW } from './projection.ts';

export type Puff =
  | 'dust'
  | 'smoke'
  | 'fire'
  | 'blast'
  | 'foam'
  | 'drop'
  | 'spark'
  | 'chip'
  | 'heal'
  | 'amber'
  | 'ghost'
  | 'trail';
/** Seconds, size at the start and the end, colour, strength, how fast it spreads and rises, and what pulls it down. */
type PuffLook = readonly [
  life: number,
  from: number,
  to: number,
  color: string,
  alpha: number,
  spread: number,
  rise: number,
  pull: number,
];
const LOOK: Record<Puff, PuffLook> = {
  dust: [0.7, 0.14, 0.42, '#bfa274', 0.5, 0.25, 0.3, 0],
  smoke: [1.9, 0.2, 0.7, '#57504c', 0.7, 0.25, 0.9, 0],
  fire: [0.55, 0.2, 0.05, '#ff9a2e', 1, 0.15, 1.2, 0],
  blast: [0.35, 0.3, 0.8, '#ffd26a', 1, 0.4, 0.5, 0],
  foam: [0.9, 0.1, 0.26, '#e8f1ee', 0.6, 0.2, 0.05, 0],
  drop: [0.5, 0.05, 0.03, '#eaf6fa', 0.95, 0.45, 1.25, -5],
  spark: [0.28, 0.04, 0.02, '#fff0a8', 1, 1.6, 1.4, -5],
  chip: [0.6, 0.045, 0.035, '#c69a63', 1, 1.5, 2.2, -7],
  heal: [1, 0.08, 0.03, '#fff0a0', 1, 0.2, 0.9, 0],
  amber: [1.1, 0.08, 0.03, '#ffc04a', 1, 0.25, 0.9, 0],
  ghost: [1.3, 0.1, 0.2, '#8dff6a', 0.7, 0.2, 0.8, 0],
  trail: [0.6, 0.06, 0.2, '#a39d97', 0.5, 0.1, 0.2, 0],
};
const SNOW_DUST = '#e6edf2';
const TINY: ReadonlySet<Puff> = new Set(['drop', 'spark', 'chip', 'trail', 'heal']);

interface Particle {
  /** Drawn under the units. */
  low: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  t: number;
  T: number;
  a: number;
  b: number;
  c: Rgb;
  o: number;
  g: number;
}
type Dot = [x: number, y: number, z: number, size: number, color: string];
type Line = [
  x0: number,
  y0: number,
  z0: number,
  x1: number,
  y1: number,
  z1: number,
  color: string,
  width: number,
];
interface Cloud {
  m: THREE.Mesh<THREE.InstancedBufferGeometry>;
  at: THREE.InstancedBufferAttribute[];
}

/** Most dots in a layer, and most lines. */
const DOTS = 1000;
const LINES = 500;
const DOT_VERTEX = `attribute vec4 ia,ib;varying vec4 vc;varying vec2 vu;varying float vs;uniform float uZ;uniform vec2 uVP;void main(){vc=ib;vu=position.xy;vs=ia.x*3.+ia.z;vec4 p=projectionMatrix*viewMatrix*vec4(ia.xyz,1.);p.xy+=position.xy*ia.w*${PPU.toFixed(1)}*uZ*2./uVP;gl_Position=vec4(p.xy,0.,1.);}`;
const DOT_FRAGMENT = `varying vec4 vc;varying vec2 vu;varying float vs;${NOISE} void main(){vec2 q=floor(vu*9.+.5)/9.;float a=vc.a>1.5?step(length(vu),1.):smoothstep(1.,.2,length(q)+(n3(vec3(q*2.2,vs))-.5)*.8)*vc.a;a=floor(a*4.+.5)/4.;if(a<.1)discard;gl_FragColor=vec4(vc.rgb,min(1.,a));}`;
const LINE_VERTEX =
  'attribute vec4 ia,ib,ic;varying vec3 vc;uniform vec2 uVP;uniform float uZ;void main(){vc=ic.rgb;vec2 a=(projectionMatrix*viewMatrix*vec4(ia.xyz,1.)).xy*uVP*.5,b=(projectionMatrix*viewMatrix*vec4(ib.xyz,1.)).xy*uVP*.5,d=normalize(b-a+vec2(1e-4)),n=vec2(-d.y,d.x);vec2 p=mix(a,b,position.x*.5+.5)+n*position.y*max(.75,ia.w*.5*uZ);gl_Position=vec4(p*2./uVP,0.,1.);}';
const LINE_FRAGMENT = 'varying vec3 vc;void main(){gl_FragColor=vec4(vc,1.);}';

export class Particles {
  private P: Particle[] = [];
  private readonly dots: Dot[] = [];
  private readonly lines: Line[] = [];
  /** Dust and foam lie under the units, fire and smoke above. */
  private readonly layers: [low: Cloud, high: Cloud];
  private readonly strokes: Cloud;
  /** The dust is snow. */
  snow = false;
  /** The camera is so far away that the smallest ones would only flicker. */
  far = false;

  constructor(scene: THREE.Scene) {
    this.layers = [
      cloud(scene, DOTS, ['ia', 'ib'], DOT_VERTEX, DOT_FRAGMENT, 4.5),
      cloud(scene, DOTS, ['ia', 'ib'], DOT_VERTEX, DOT_FRAGMENT, 10),
    ];
    this.strokes = cloud(scene, LINES, ['ia', 'ib', 'ic'], LINE_VERTEX, LINE_FRAGMENT, 10);
  }

  clear(): void {
    this.P.length = 0;
  }

  dispose(): void {
    this.clear();
    for (const c of [...this.layers, this.strokes]) {
      c.m.removeFromParent();
      c.m.geometry.dispose();
      (c.m.material as THREE.Material).dispose();
    }
  }

  dot(...d: Dot): void {
    this.dots.push(d);
  }

  line(...l: Line): void {
    this.lines.push(l);
  }

  puff(x: number, y: number, z: number, k: Puff, s = 1): void {
    if (this.P.length >= DOTS - 60 || (this.far && TINY.has(k))) {
      return;
    }
    const R = Math.random;
    const T = LOOK[k];
    const v = T[5];
    this.P.push({
      low: k === 'foam' || k === 'dust',
      x,
      y,
      z,
      vx: (R() - 0.5) * v * 2,
      vy: T[6] * (0.6 + R() * 0.7),
      vz: (R() - 0.5) * v * 2,
      t: 0,
      T: T[0] * (0.7 + R() * 0.6),
      a: T[1] * s,
      b: T[2] * s,
      c: rgbOf(k === 'dust' && this.snow ? SNOW_DUST : T[3]),
      o: T[4],
      g: T[7],
    });
  }

  /** A spear or a stone breaks the water: a ring of foam and a few drops. */
  splash(x: number, y: number, z: number): void {
    for (let i = 0; i < 4; i++) {
      const a = i * 1.571 + Math.random();
      this.puff(x + Math.sin(a) * 0.05, y, z + Math.cos(a) * 0.05, 'foam', 0.55);
    }
    for (let i = 0; i < 5; i++) {
      this.puff(x, y + 0.03, z, 'drop');
    }
  }

  /** Moves everything on and draws it. Dots and lines last one frame. */
  step(dt: number): void {
    const N = [0, 0];
    this.P = this.P.filter((p) => (p.t += dt) < p.T);
    const put = (L: 0 | 1, x: number, y: number, z: number, s: number, c: Rgb, o: number) => {
      if (N[L] < DOTS) {
        const i = N[L]++ * 4;
        const [a, b] = this.layers[L].at;
        a.array.set([x, y, z, s], i);
        b.array.set([c[0], c[1], c[2], o], i);
      }
    };
    for (const [x, y, z, s, c] of this.dots) {
      put(1, x, y, z, s, rgbOf(c), 2);
    }
    this.dots.length = 0;
    for (const p of this.P) {
      p.vy += p.g * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const k = p.t / p.T;
      put(p.low ? 0 : 1, p.x, p.y, p.z, p.a + (p.b - p.a) * k, p.c, p.o * (1 - k * k));
    }
    this.layers.forEach((l, i) => show(l, N[i]));
    const n = Math.min(LINES, this.lines.length);
    const [la, lb, lc] = this.strokes.at;
    for (let m = 0; m < n; m++) {
      const [x, y, z, u, v, w, c, k] = this.lines[m];
      la.array.set([x, y, z, k], m * 4);
      lb.array.set([u, v, w, 0], m * 4);
      lc.array.set([...rgbOf(c), 1], m * 4);
    }
    this.lines.length = 0;
    show(this.strokes, n);
  }
}

function show({ m, at }: Cloud, n: number): void {
  m.geometry.instanceCount = n;
  m.visible = n > 0;
  for (const a of at) {
    a.needsUpdate = true;
  }
}

function cloud(
  scene: THREE.Scene,
  n: number,
  names: string[],
  vertexShader: string,
  fragmentShader: string,
  order: number,
): Cloud {
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute(
    'position',
    new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3),
  );
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const at = names.map((k) => {
    const a = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4);
    a.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute(k, a);
    return a;
  });
  const m = new THREE.Mesh(
    g,
    new THREE.ShaderMaterial({
      transparent: true,
      depthTest: false,
      depthWrite: false,
      uniforms: { ...UNI, ...VIEW },
      vertexShader,
      fragmentShader,
    }),
  );
  m.frustumCulled = false;
  m.renderOrder = order;
  scene.add(m);
  return { m, at };
}
