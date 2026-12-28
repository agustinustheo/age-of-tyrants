// Draws the pictures of one sheet as instanced billboards.
import type { Rgb } from '@tyrants/models';
import { U as UNI } from '@tyrants/models';
import * as THREE from 'three';
import { PPU, VIEW } from '../projection.ts';
import type { Sheet } from './bake.ts';
import { HALVES, shrunk } from './shrink.ts';

/** On a smaller sheet the anchor moves to a whole pixel of it, or at half the size everything would be blurred. */
const VS = `attribute vec4 iP,iF; attribute vec3 iC; uniform vec2 uVP; uniform float uZ,uN,uK,uL; uniform sampler2D uTab,uFow; uniform float uFowOn; varying vec2 vU; varying vec3 vC; varying vec2 vF; varying float vA,vH;
  void main(){ int fi=int(iF.x+.5); vec4 bx=texelFetch(uTab,ivec2(fi,0),0); vec2 an=texelFetch(uTab,ivec2(fi,1),0).xy; an=floor((an+bx.xy)/uL+.5)*uL-bx.xy; vec4 c=projectionMatrix*viewMatrix*vec4(iP.xyz,1.); vec2 px=floor((c.xy*.5+.5)*uVP+.5), off=(position.xy*bx.zw-an)*uZ/uK; float s=iP.x+iP.z+iP.w+iF.w*off.x/(uZ*${PPU.toFixed(1)})*1.41421; vU=bx.xy+position.xy*bx.zw; vC=iC; vA=iF.y; vH=iF.z; vF=uFowOn>.5?textureLod(uFow,iP.xz/uN,0.).rg:vec2(1.); gl_Position=vec4((px+off)/uVP*2.-1.,1.-2.*(s+4.)/(2.*uN+12.),1.); }`;
/**
 * vU is a place on the sheet, uL how many of its pixels one of the texture stands for, and uM how large one of the
 * texture is on the screen. `look` mixes the four pixels around a place. Empty, shadow and body do not mix: the most
 * common of them wins, so that an outline stays an outline at every zoom.
 */
const LOOK = `uniform sampler2D uMap; uniform float uL,uM; varying vec2 vU,vF; varying vec3 vC; varying float vA,vH;
  vec4 look(vec2 u){ vec2 p=u/uL-.5, b=floor(p), f=p-b, g=clamp((f-.5)*max(1.,uM)+.5,0.,1.); vec4 c=vec4(0.); float wb=0., wc=0., ws=0.; for(int i=0;i<4;i++){ ivec2 o=ivec2(i&1,i>>1); vec4 x=texelFetch(uMap,ivec2(b)+o,0); vec2 k=mix(1.-f,f,vec2(o)), q=mix(1.-g,g,vec2(o)); float w=k.x*k.y, v=q.x*q.y+1e-4; if(x.a>.45){ wb+=w; wc+=v; c+=x*v; } else if(x.a>.15) ws+=w; } return wb>=.5?c/wc:wb+ws>=.5?vec4(0.,0.,0.,.25):vec4(0.); }
  float body(vec2 u){ return step(.45,texelFetch(uMap,ivec2(floor(u/uL)),0).a); }
  float inner(){ vec2 e=vec2(max(uL,uL/uM),0.); return min(min(body(vU+e.xy),body(vU-e.xy)),min(body(vU+e.yx),body(vU-e.yx))); }`;
const FS = (main: string) => `${LOOK} void main(){ ${main} }`;
const FOG =
  'float e=smoothstep(.2,.8,vF.r),v=smoothstep(.15,.85,vF.g); c=mix(mix(c,vec3(dot(c,vec3(.33))),.4)*.5,c,v)*e;';
const BODY = FS(
  `vec4 t=look(vU); if(t.a<.45) discard; float k=clamp((1.-t.a)*2.,0.,1.); float l=dot(t.rgb,vec3(.33)); vec3 c=mix(t.rgb,vC*(.18+l*1.02)+max(0.,l-.72)*.6,smoothstep(.15,.6,k)); c=mix(c,vec3(1.,.42,.3),vH); ${FOG} gl_FragColor=vec4(c,vA);`,
);
const SHADOW = FS(
  `vec4 t=look(vU); if(t.a<.15||t.a>.45) discard; gl_FragColor=vec4(.02,.03,.06,.42*vA*smoothstep(.2,.8,vF.r));`,
);
/** What something hides: its outline, filled with a little of itself. */
const GHOST = FS(
  'vec4 t=look(vU); if(t.a<.45) discard; gl_FragColor=inner()<.5?vec4(mix(vC,vec3(1.),.75),.95):vec4(mix(vC,t.rgb,.45),.62);',
);
/** The same for a building: more of itself, for it is large. */
const SEEN = FS(
  `vec4 t=look(vU); if(t.a<.45) discard; bool edge=inner()<.5; vec3 c=edge?mix(vC,vec3(1.),.6):mix(vC,t.rgb*1.15,.75); ${FOG} gl_FragColor=vec4(c,(edge?.85:.5)*vA);`,
);
/** The hidden part of a building about to be placed, in the colour that says whether it fits. */
const PLAN = FS(
  'vec4 t=look(vU); if(t.a<.45) discard; vec3 k=vH>.1?vec3(1.,.36,.26):vec3(.62,1.,.66); gl_FragColor=inner()<.5?vec4(k,.95):vec4(mix(k,t.rgb,.55),.5);',
);
/** Only the outline, over everything. */
const RIM = FS(
  'vec4 t=look(vU); if(t.a<.45||inner()>.5) discard; gl_FragColor=vec4(mix(vC,vec3(1.),.8),.85);',
);

export interface SpriteOptions {
  /** Also draw a silhouette where it is hidden behind scenery. */
  unit?: boolean;
  /** Lies on the ground. */
  flat?: boolean;
  shadow?: boolean;
}
/**
 * Another way to draw the same pictures: `seen` is a silhouette of what hides behind something, `plan` a building
 * about to be placed, and `rim` the outline of what is under the pointer.
 */
export type Way = 'seen' | 'plan' | 'rim';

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
  /** The texture for this zoom, how many pixels of the sheet one of its pixels is, and how large it is on the screen. */
  private readonly map = { value: null as THREE.Texture | null };
  private readonly less = { value: 1 };
  private readonly more = { value: 1 };
  private readonly ways: Partial<Record<Way, Sprites>> = {};

  /** `layer` is its place in the drawing order. */
  constructor(
    scene: THREE.Scene,
    atlas: Sheet,
    layer: number,
    { unit = false, flat = false, shadow = true }: SpriteOptions = {},
    way?: Way,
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
          uMap: this.map,
          uL: this.less,
          uM: this.more,
          uK: { value: atlas.scale },
          uTab: { value: atlas.tab },
        },
        ...o,
      });
    const g = this.grow(way ? 8 : 32);
    const add = (m: THREE.Material, ord: number) => {
      const x = new THREE.Mesh(g, m);
      x.frustumCulled = false;
      x.renderOrder = ord;
      scene.add(x);
      this.meshes.push(x);
    };
    if (way) {
      if (way === 'rim') {
        add(mk(RIM, { depthTest: false, depthWrite: false }), 9.5);
      } else {
        const hidden = { depthFunc: THREE.GreaterDepth, depthWrite: false };
        add(mk(way === 'plan' ? PLAN : SEEN, hidden), layer);
        this.through = way === 'seen' ? this.meshes[0] : null;
      }
      if (way === 'plan') {
        add(mk(BODY), layer + 0.1);
      }
      return;
    }
    if (shadow) {
      add(mk(SHADOW, { depthTest: false, depthWrite: false }), 4);
    }
    add(mk(BODY, flat ? { depthTest: false, depthWrite: false } : {}), layer);
    if (unit) {
      add(mk(GHOST, { depthFunc: THREE.GreaterDepth, depthWrite: false }), 6);
      this.through = this.meshes[this.meshes.length - 1];
    }
  }

  private grow(cap: number): THREE.InstancedBufferGeometry {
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
    return g;
  }

  begin(): void {
    this.n = 0;
    for (const w of Object.values(this.ways)) {
      w.begin();
    }
  }

  /** The same pictures drawn in another way. */
  as(way: Way): Sprites {
    return (this.ways[way] ||= new Sprites(
      this.scene,
      this.at,
      way === 'plan' ? 8 : 6,
      { shadow: false },
      way,
    ));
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
    for (const w of Object.values(this.ways)) {
      w.end(silhouettes);
    }
    if (this.g) {
      this.g.instanceCount = this.n;
    }
    for (const m of this.meshes) {
      m.visible = this.n > 0 && (silhouettes || m !== this.through);
    }
    if (this.n) {
      this.fit();
      for (const b of this.a) {
        b.clearUpdateRanges();
        b.addUpdateRange(0, this.n * b.itemSize);
        b.needsUpdate = true;
      }
    }
  }

  /** Takes the size of the sheet that comes closest to the zoom. The sharper ones are never needed smaller. */
  private fit(): void {
    const k = VIEW.uZ.value / this.at.scale;
    const most = this.at.scale > 1 ? 0 : HALVES;
    const times = Math.max(0, Math.min(most, Math.round(Math.log2(1 / k) - 0.1)));
    this.map.value = shrunk(this.at, times).texture;
    this.less.value = 2 ** times;
    this.more.value = k * 2 ** times;
  }

  dispose(): void {
    for (const w of Object.values(this.ways)) {
      w.dispose();
    }
    for (const m of this.meshes) {
      this.scene.remove(m);
      m.material.dispose();
    }
    this.g?.dispose();
  }
}
