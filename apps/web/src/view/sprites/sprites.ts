// Draws the pictures of one sheet as instanced billboards.
import type { Rgb } from '@tyrants/models';
import { U as UNI } from '@tyrants/models';
import * as THREE from 'three';
import { PPU, VIEW } from '../projection.ts';
import type { Sheet } from './bake.ts';

const VS = `attribute vec4 iP,iF; attribute vec3 iC; uniform vec2 uVP,uAt; uniform float uZ,uN; uniform sampler2D uTab,uFow; uniform float uFowOn; varying vec2 vU; varying vec3 vC; varying vec2 vF; varying float vA,vH;
  void main(){ int fi=int(iF.x+.5); vec4 bx=texelFetch(uTab,ivec2(fi,0),0); vec2 an=texelFetch(uTab,ivec2(fi,1),0).xy; vec4 c=projectionMatrix*viewMatrix*vec4(iP.xyz,1.); vec2 px=floor((c.xy*.5+.5)*uVP+.5), off=(position.xy*bx.zw-an)*uZ; float s=iP.x+iP.z+iP.w+iF.w*off.x/(uZ*${PPU.toFixed(1)})*1.41421; vU=(bx.xy+position.xy*bx.zw)/uAt; vC=iC; vA=iF.y; vH=iF.z; vF=uFowOn>.5?textureLod(uFow,iP.xz/uN,0.).rg:vec2(1.); gl_Position=vec4((px+off)/uVP*2.-1.,1.-2.*(s+4.)/(2.*uN+12.),1.); }`;
const FS = (body: string) =>
  `uniform sampler2D uMap; varying vec2 vU,vF; varying vec3 vC; varying float vA,vH; void main(){ vec4 t=texture2D(uMap,vU); ${body} }`;
const FOG =
  'float e=smoothstep(.2,.8,vF.r),v=smoothstep(.15,.85,vF.g); c=mix(mix(c,vec3(dot(c,vec3(.33))),.4)*.5,c,v)*e;';
const BODY = FS(
  `if(t.a<.45) discard; float k=clamp((1.-t.a)*2.,0.,1.); float l=dot(t.rgb,vec3(.33)); vec3 c=mix(t.rgb,vC*(.18+l*1.02)+max(0.,l-.72)*.6,smoothstep(.15,.6,k)); c=mix(c,vec3(1.,.42,.3),vH); ${FOG} gl_FragColor=vec4(c,vA);`,
);
const SHADOW = FS(
  `if(t.a<.15||t.a>.45) discard; gl_FragColor=vec4(.02,.03,.06,.42*vA*smoothstep(.2,.8,vF.r));`,
);
const GHOST =
  'uniform vec2 uAt; ' +
  FS(
    'if(t.a<.45) discard; vec2 e=1./uAt; float n=min(min(texture2D(uMap,vU+vec2(e.x,0.)).a,texture2D(uMap,vU-vec2(e.x,0.)).a),min(texture2D(uMap,vU+vec2(0.,e.y)).a,texture2D(uMap,vU-vec2(0.,e.y)).a)); gl_FragColor=n<.45?vec4(mix(vC,vec3(1.),.75),.95):vec4(mix(vC,t.rgb,.45),.62);',
  );

export interface SpriteOptions {
  /** Also draw a silhouette where it is hidden behind scenery. */
  unit?: boolean;
  /** Lies on the ground. */
  flat?: boolean;
  shadow?: boolean;
}

export class Sprites {
  readonly at: Sheet;
  private readonly scene: THREE.Scene;
  private readonly meshes: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.Material>[] = [];
  /** The one of them that shows through scenery. */
  private through: THREE.Mesh | null = null;
  /** How many there are, and how many fit. */
  private n = 0;
  private cap = 0;
  private g: THREE.InstancedBufferGeometry | null = null;
  /** For each one: place and depth bias, then frame, alpha, flash and slope, then the player's colour. */
  private a: THREE.InstancedBufferAttribute[] = [];

  /** `layer` is its place in the drawing order. */
  constructor(
    scene: THREE.Scene,
    atlas: Sheet,
    layer: number,
    { unit = false, flat = false, shadow = true }: SpriteOptions = {},
  ) {
    this.at = atlas;
    this.scene = scene;
    const mk = (fs: string, o: THREE.ShaderMaterialParameters = {}) =>
      new THREE.ShaderMaterial({
        transparent: true,
        vertexShader: VS,
        fragmentShader: fs,
        uniforms: {
          ...VIEW,
          uFow: UNI.uFow,
          uFowOn: UNI.uFowOn,
          uN: UNI.uN,
          uMap: { value: atlas.tex },
          uTab: { value: atlas.tab },
          uAt: { value: new THREE.Vector2(atlas.W, atlas.H) },
        },
        ...o,
      });
    const add = (m: THREE.Material, ord: number) => {
      const x = new THREE.Mesh(new THREE.InstancedBufferGeometry(), m);
      x.frustumCulled = false;
      x.renderOrder = ord;
      scene.add(x);
      this.meshes.push(x);
    };
    if (shadow) {
      add(mk(SHADOW, { depthTest: false, depthWrite: false }), 4);
    }
    add(mk(BODY, flat ? { depthTest: false, depthWrite: false } : {}), layer);
    if (unit) {
      add(mk(GHOST, { depthFunc: THREE.GreaterDepth, depthWrite: false }), 6);
      this.through = this.meshes[this.meshes.length - 1];
    }
    this.grow(32);
  }

  private grow(cap: number): void {
    const old = this.a;
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute(
      'position',
      new THREE.Float32BufferAttribute([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0], 3),
    );
    g.setIndex([0, 1, 2, 0, 2, 3]);
    this.a = [4, 4, 3].map((n, i) => {
      const b = new THREE.InstancedBufferAttribute(new Float32Array(cap * n), n);
      b.setUsage(THREE.DynamicDrawUsage);
      if (old.length) {
        b.array.set(old[i].array);
      }
      g.setAttribute(['iP', 'iF', 'iC'][i], b);
      return b;
    });
    this.g?.dispose();
    this.g = g;
    this.cap = cap;
    for (const m of this.meshes) {
      m.geometry = g;
    }
  }

  begin(): void {
    this.n = 0;
  }

  add(
    x: number,
    y: number,
    z: number,
    frame: number,
    c: Rgb = [1, 1, 1],
    bias = 0,
    alpha = 1,
    flash = 0,
    slope = 0,
  ): void {
    if (this.n >= this.cap) {
      this.grow(this.cap * 2);
    }
    const i = this.n++;
    const p = this.a[0].array;
    const f = this.a[1].array;
    const q = this.a[2].array;
    p[i * 4] = x;
    p[i * 4 + 1] = y;
    p[i * 4 + 2] = z;
    p[i * 4 + 3] = bias;
    f[i * 4] = frame;
    f[i * 4 + 1] = alpha;
    f[i * 4 + 2] = flash;
    f[i * 4 + 3] = slope;
    q[i * 3] = c[0];
    q[i * 3 + 1] = c[1];
    q[i * 3 + 2] = c[2];
  }

  /** `silhouettes`: whether units show through what hides them. */
  end(silhouettes = true): void {
    if (this.g) {
      this.g.instanceCount = this.n;
    }
    for (const m of this.meshes) {
      m.visible = this.n > 0 && (silhouettes || m !== this.through);
    }
    if (this.n) {
      for (const b of this.a) {
        b.clearUpdateRanges();
        b.addUpdateRange(0, this.n * b.itemSize);
        b.needsUpdate = true;
      }
    }
  }

  dispose(): void {
    for (const m of this.meshes) {
      this.scene.remove(m);
      m.material.dispose();
    }
    this.g?.dispose();
  }
}
