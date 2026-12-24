// Pre-renders the 3D models into 8-direction isometric sprite atlases, the way
// late-90s RTS art was made, and draws them as instanced billboards.
// Atlas alpha: 0 empty, .25 ground shadow, .5-1 body (1 - .5 * team-colour amount).
import * as THREE from '../vendor/three.module.js';
import { A, U as UNI, NOISE, VERT_HEAD, unitMaterial, depthMaterial, Batch, col } from './geo.js';
import { unitGeo, natureGeo } from './models.js';
import { buildingGeo } from './buildings.js';
import { UNITS, BUILDINGS } from './data.js';

export const PPU = 56; // sprite pixels per tile edge unit
const H = Math.SQRT1_2;
const SP = 0.5;
const CP = Math.sqrt(3) / 2;
export const RIGHT = [H, 0, -H];
export const UP = [-SP * H, CP, -SP * H];
export const FWD = [-CP * H, -SP, -CP * H];
const SHX = H * 0.55 - 0.26;
const SHZ = -H * 0.55 - 0.26; // ground shadow offset per unit of height
export const SUN = new THREE.Vector3(-SHX, 1, -SHZ).normalize();
export const TOS =
  'vec3 toS(vec3 c){c=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14);return pow(clamp(c,0.,1.),vec3(1./2.2));}';

let R = null;
let S = null;

export function initSprites(renderer) {
  R = renderer;
  const sc = new THREE.Scene();
  const sun = new THREE.DirectionalLight('#fff0d4', 3.5);
  sun.position.copy(SUN).multiplyScalar(50);
  sc.add(sun, new THREE.HemisphereLight('#c9dcf2', '#7c6844', 1.75));
  const mat = unitMaterial({ bake: 1 });
  const dep = depthMaterial();
  const sh = new THREE.ShaderMaterial({
    blending: THREE.NoBlending,
    depthWrite: false,
    depthTest: false,
    side: THREE.DoubleSide,
    uniforms: UNI,
    vertexShader:
      VERT_HEAD +
      `void main(){vec3 p=position,n=normal;deform(p,n);vClip=iT.w-position.y;vec3 o=instanceMatrix[3].xyz;vec3 l=(instanceMatrix*vec4(p,1.)).xyz-o;float y=max(l.y,0.);l=vec3(l.x+${SHX.toFixed(4)}*y,0.,l.z+${SHZ.toFixed(4)}*y);gl_Position=projectionMatrix*viewMatrix*vec4(o+l,1.);}`,
    fragmentShader:
      'varying float vClip;void main(){if(vClip<0.)discard;gl_FragColor=vec4(0.,0.,0.,.25);}',
  });
  const cam = new THREE.OrthographicCamera(0, 1, 1, 0, 1, 400);
  cam.position.set(-FWD[0] * 200, -FWD[1] * 200, -FWD[2] * 200);
  cam.lookAt(0, 0, 0);
  const big = new THREE.WebGLRenderTarget(16, 16, {
    magFilter: THREE.NearestFilter,
    minFilter: THREE.NearestFilter,
  });
  const q = new THREE.BufferGeometry();
  q.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
  const blit = new THREE.ShaderMaterial({
    blending: THREE.NoBlending,
    depthTest: false,
    depthWrite: false,
    uniforms: { t: { value: big.texture }, o: { value: 0 }, leaf: { value: 0 } },
    vertexShader: 'void main(){gl_Position=vec4(position.xy,0.,1.);}',
    fragmentShader: `uniform sampler2D t;uniform float o,leaf;float hh(vec2 q){return fract(sin(dot(q,vec2(12.9898,78.233)))*43758.5453);}
    float body(ivec2 p){return step(.45,texelFetch(t,p,0).a);}
    void main(){vec2 fc=floor(gl_FragCoord.xy-vec2(0.,o));ivec2 p=ivec2(fc)*2;float l1=hh(floor(fc/vec2(3.,2.))),l2=hh(floor((fc+vec2(1.,0.))/2.)+7.);if(leaf>.5){vec4 z=texelFetch(t,p,0);ivec2 j=p+ivec2((l1-.5)*13.,(l2-.5)*11.);vec4 y=texelFetch(t,j,0);if(z.a<.45&&y.a>.45&&y.g>y.r*1.04||z.a>.45&&z.g>z.r*1.04&&(y.a<.45||y.g>y.r*1.04))p=j;}vec3 c=vec3(0.);float a=0.,b=0.,s=0.;for(int i=0;i<4;i++){vec4 x=texelFetch(t,p+ivec2(i&1,i>>1),0);if(x.a>.45){c+=x.rgb;a+=x.a;b+=1.;}else if(x.a>.15)s+=1.;}
    if(b>1.5){float e=min(min(body(p+ivec2(-2,0)),body(p+ivec2(3,0))),min(body(p+ivec2(0,-2)),body(p+ivec2(0,3))));c/=b;if(leaf>.5&&c.g>c.r*1.04)c=(c*vec3(.86,.86,.9)+.02)*(.62+.42*l1+.40*l2)*(1.+.25*step(.86,hh(fc)));c=floor(c*mix(.66,1.,e)*30.+.5)/30.;gl_FragColor=vec4(c,a/b);}else if(b+s>1.5)gl_FragColor=vec4(0.,0.,0.,.25);else gl_FragColor=vec4(0.);}`,
  });
  const qs = new THREE.Scene();
  const qm = new THREE.Mesh(q, blit);
  qm.frustumCulled = false;
  qs.add(qm);
  S = { sc, mat, dep, sh, cam, big, qs, blit, qc: new THREE.Camera() };
}

const dot = (a, x, y, z) => a[0] * x + a[1] * y + a[2] * z;

// vertex positions with the wings turned as the shader turns them at this point of the beat
const flapped = (g, ph) => {
  const { position, aA, aB, aX } = g.attributes;
  const Q = position.array.slice();
  const up = Math.sin(ph) * 0.5 + 0.12;
  const tip = Math.sin(ph - 1) * 0.55;
  const turn = { [A.WINGL]: up, [A.WINGR]: -up, [A.TIPL]: tip, [A.TIPR]: -tip };
  for (let i = 0; i < position.count; i++) {
    for (const [pv, w] of [
      [aA, aX.getX(i)],
      [aB, aX.getY(i)],
    ]) {
      const t = turn[Math.round(pv.getW(i))];
      if (!t || !w) {
        continue;
      }
      const c = Math.cos(t * w);
      const q = Math.sin(t * w);
      const x = Q[i * 3] - pv.getX(i);
      const y = Q[i * 3 + 1] - pv.getY(i);
      Q[i * 3] = pv.getX(i) + x * c - y * q;
      Q[i * 3 + 1] = pv.getY(i) + x * q + y * c;
    }
  }
  return Q;
};

// frames: [{ yaw, phase, move, atk, vr, roll, pitch, y, clip, time, s, sy, extra }]
// A frame with "as" is not drawn again but shows that earlier frame.
// Every frame keeps only the room its pose needs; "tab" holds each frame's rectangle and anchor.
export function bake(geos, frames, o = {}) {
  geos = Array.isArray(geos) ? geos : [geos];
  const pad = 2 + Math.ceil((o.margin ?? 0.08) * PPU);
  const memo = {};
  const hull = (f) => {
    const key = [
      f.yaw || 0,
      f.roll || 0,
      f.y || 0,
      f.extra ? 1 : 0,
      o.flap ? f.phase || 0 : 0,
    ].join();
    if (memo[key]) {
      return memo[key];
    }
    let x0 = 1e9;
    let x1 = -1e9;
    let y0 = 1e9;
    let y1 = -1e9;
    for (let gi = 0; gi < geos.length; gi++) {
      if (gi && !f.extra) {
        continue;
      }
      const P = o.flap ? flapped(geos[gi], f.phase || 0) : geos[gi].attributes.position.array;
      const s = (gi ? f.extra.s : f.s) || 1;
      const sy = gi ? f.extra.sy || 1 : 1;
      const cy = Math.cos(f.yaw || 0);
      const q = Math.sin(f.yaw || 0);
      const cr = Math.cos(f.roll || 0);
      const sr = Math.sin(f.roll || 0);
      for (let i = 0; i < P.length; i += 9) {
        const a = P[i] * s;
        const b = P[i + 1] * s * sy;
        const z = P[i + 2] * s;
        const u = a * cr - b * sr;
        const y = a * sr + b * cr + (f.y || 0);
        const X = u * cy + z * q;
        const Z = -u * q + z * cy;
        if (y < -0.9 && !o.deep && !o.flap) {
          continue;
        }
        const r = dot(RIGHT, X, y, Z);
        const v = dot(UP, X, y, Z);
        x0 = Math.min(x0, r);
        x1 = Math.max(x1, r);
        y0 = Math.min(y0, v);
        y1 = Math.max(y1, v);
        if (o.shadow !== false && y > 0) {
          const A = X + SHX * y;
          const B = Z + SHZ * y;
          const r2 = dot(RIGHT, A, 0, B);
          const v2 = dot(UP, A, 0, B);
          x0 = Math.min(x0, r2);
          x1 = Math.max(x1, r2);
          y0 = Math.min(y0, v2);
          y1 = Math.max(y1, v2);
        }
      }
    }
    return (memo[key] = {
      w: Math.ceil((x1 - x0) * PPU) + pad * 2,
      h: Math.ceil((y1 - y0) * PPU) + pad * 2,
      ax: Math.round(-x0 * PPU) + pad,
      ay: Math.round(-y0 * PPU) + pad,
    });
  };
  // shelf packing, tallest first
  const n = frames.length;
  const box = frames.map(hull);
  const order = box
    .map((_, i) => i)
    .filter((i) => frames[i].as === undefined)
    .sort((a, b) => box[b].h - box[a].h || a - b);
  const area = order.reduce((t, i) => t + box[i].w * box[i].h, 0);
  const lim = Math.min(
    4096,
    Math.max(256, ...box.map((b) => b.w), Math.ceil(Math.sqrt(area) * 1.15)),
  );
  const rows = [];
  let row = null;
  let W = 0;
  let HH = 0;
  for (const i of order) {
    if (!row || row.x + box[i].w > lim) {
      row = { x: 0, y: HH, h: box[i].h, L: [] };
      rows.push(row);
      HH += row.h;
    }
    row.L.push([i, row.x]);
    row.x += box[i].w;
    W = Math.max(W, row.x);
  }
  const tab = new Float32Array(n * 2 * 4);
  for (const r of rows) {
    for (const [i, x] of r.L) {
      tab.set([x, r.y, box[i].w, box[i].h], i * 4);
      tab.set([box[i].ax, box[i].ay, 0, 0], (n + i) * 4);
    }
  }
  frames.forEach((f, i) => {
    if (f.as !== undefined) {
      for (const o of [0, n * 4]) {
        tab.copyWithin(o + i * 4, o + f.as * 4, o + f.as * 4 + 4);
      }
    }
  });
  const tt = new THREE.DataTexture(tab, n, 2, THREE.RGBAFormat, THREE.FloatType);
  tt.needsUpdate = true;
  const at = new THREE.WebGLRenderTarget(W, HH, {
    magFilter: THREE.NearestFilter,
    minFilter: THREE.NearestFilter,
    depthBuffer: false,
    generateMipmaps: false,
  });
  const { sc, cam, big } = S;
  const mh = rows[0].h;
  big.setSize(W * 2, mh * 2);
  const keep = [
    R.getRenderTarget(),
    R.autoClear,
    R.getClearAlpha(),
    R.getClearColor(new THREE.Color()),
    UNI.uTime.value,
    R.shadowMap.enabled,
  ];
  R.shadowMap.enabled = false;
  UNI.uTime.value = 0;
  R.setClearColor(0, 0);
  R.autoClear = false;
  cam.right = W / PPU;
  cam.top = mh / PPU;
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld();
  const bs = geos.map(
    (g) => new Batch(g, S.mat, S.dep, sc, Math.max(...rows.map((r) => r.L.length)), false),
  );
  for (const r of rows) {
    bs.forEach((b, gi) => {
      b.begin();
      for (const [i, x] of r.L) {
        const f = frames[i];
        if (gi && !f.extra) {
          continue;
        }
        const e = gi ? { ...f, ...f.extra } : f;
        const X = (x + box[i].ax) / PPU;
        const Y = box[i].ay / PPU;
        b.add(
          RIGHT[0] * X + UP[0] * Y,
          RIGHT[1] * X + UP[1] * Y + (f.y || 0),
          RIGHT[2] * X + UP[2] * Y,
          e.yaw || 0,
          e.s || 1,
          e.phase || 0,
          e.move || 0,
          e.atk || 0,
          e.vr || 0,
          [1, 1, 1],
          e.clip ?? 1e3,
          e.time || 0,
          0,
          e.roll || 0,
          e.pitch || 0,
          e.sy || 1,
        );
      }
      b.end();
    });
    R.setRenderTarget(big);
    R.clear();
    if (o.shadow !== false) {
      for (const b of bs) {
        b.mesh.material = S.sh;
      }
      R.render(sc, cam);
      for (const b of bs) {
        b.mesh.material = S.mat;
      }
    }
    R.render(sc, cam);
    at.viewport.set(0, r.y, W, r.h);
    at.scissor.set(0, r.y, W, r.h);
    at.scissorTest = true;
    S.blit.uniforms.o.value = r.y;
    S.blit.uniforms.leaf.value = o.leaf ? 1 : 0;
    R.setRenderTarget(at);
    R.render(S.qs, S.qc);
  }
  for (const b of bs) {
    sc.remove(b.mesh);
    b.mesh.dispose();
  }
  [, R.autoClear] = keep;
  R.setRenderTarget(keep[0]);
  R.setClearColor(keep[3], keep[2]);
  UNI.uTime.value = keep[4];
  R.shadowMap.enabled = keep[5];
  return { rt: at, tex: at.texture, tab: tt, W, H: HH, n };
}

// ---------------------------------------------------------------- what to bake
export const DIRS = 8;
export const WALK = 8;
export const ATK = 6;
export const DIE = 3;
export const PER = 1 + WALK + ATK + DIE;
export const F = { idle: 0, walk: 1, atk: 1 + WALK, die: 1 + WALK + ATK };

export function bakeUnit(type, vr = 0) {
  const load = !UNITS[type];
  const d = UNITS[type] || UNITS.villager;
  const air = d.domain === 'air';
  const sea = d.domain === 'water';
  const fr = [];
  for (let k = 0; k < DIRS; k++) {
    const yaw = (k * Math.PI) / 4;
    const b = { yaw, vr };
    const rest = fr.length;
    const calm = d.volley || load ? { as: rest } : {}; // on the howdah the archers do the shooting: the animal just stands. Nobody works or dies with a load in hand
    fr.push({ ...b, phase: air ? 0.6 : 0, time: 0.4 });
    for (let i = 0; i < WALK; i++) {
      fr.push({
        ...b,
        phase: (i / WALK) * 6.2832,
        move: 1,
        time: (i / WALK) * 1.396,
        pitch: air ? 0.08 : 0,
      });
    }
    for (let i = 0; i < ATK; i++) {
      fr.push({
        ...b,
        ...calm,
        atk: (i + 0.5) / ATK,
        time: 0.4 + i * 0.1,
        phase: air ? (i / ATK) * 6.2832 : 0,
      });
    }
    for (let i = 1; i <= DIE; i++) {
      const t = i / DIE;
      fr.push({
        ...b,
        ...(load ? calm : {}),
        roll: (sea ? 0.4 : 1.45) * t,
        y: sea ? -0.12 * i : d.r * 0.32 * t,
        time: 0.4,
      });
    }
  }
  return bake(unitGeo(type), fr, {
    shadow: !air && !sea,
    flap: air,
    margin: air ? 0.4 : d.r > 0.5 ? 0.3 : 0.22,
  });
}

export const BF = { full: 0, s1: 1, s2: 2, s3: 3, rubble: 4, spin: 5 };

export function bakeBuilding(type, style, rot = 0) {
  const d = BUILDINGS[type];
  const yaw = rot ? Math.PI / 2 : 0;
  const size = Math.max(d.w, d.d);
  const sc = d.wall ? undefined : { s: size, sy: Math.min(1, (d.h / size) * 1.05), clip: 1e3 };
  const b = { yaw };
  const fr = [
    { ...b, time: 0.4 },
    { ...b, clip: 0.07, extra: sc },
    { ...b, clip: d.h * 0.3, extra: sc },
    { ...b, clip: d.h * 0.62, extra: sc },
    { ...b, clip: Math.min(0.3, d.h * 0.3) },
  ];
  if (type === 'mill') {
    for (let i = 0; i < 8; i++) {
      fr.push({ ...b, time: ((i / 8) * (Math.PI / 2)) / 0.9 });
    }
  }
  return bake([buildingGeo(type, style), buildingGeo('scaffold', style)], fr, {
    margin: 0.08,
    deep: type === 'dock',
    shadow: type !== 'dock',
  });
}

export function bakeNature(kind, v) {
  const tree = ['oak', 'redwood', 'fern', 'palm', 'pine'].includes(kind);
  const fr = [{ yaw: v * 2 }];
  if (tree) {
    for (const r of [0.5, 1.1, 1.5]) {
      fr.push({ yaw: v * 2, roll: r });
    }
  }
  if (kind === 'fish') {
    for (let i = 1; i < 4; i++) {
      fr.push({ yaw: i * 0.39, time: i });
    }
  }
  return bake(natureGeo(kind, v), fr, {
    shadow: kind !== 'fish' && kind !== 'tuft',
    leaf: tree || kind === 'bush',
    margin: 0.14,
  });
}

// ---------------------------------------------------------------- drawing
export const VIEW = { uVP: { value: new THREE.Vector2(1, 1) }, uZ: { value: 1 } };
const VS = `attribute vec4 iP,iF; attribute vec3 iC; uniform vec2 uVP,uAt; uniform float uZ,uN; uniform sampler2D uTab,uFow; uniform float uFowOn; varying vec2 vU; varying vec3 vC; varying vec2 vF; varying float vA,vH;
  void main(){ int fi=int(iF.x+.5); vec4 bx=texelFetch(uTab,ivec2(fi,0),0); vec2 an=texelFetch(uTab,ivec2(fi,1),0).xy; vec4 c=projectionMatrix*viewMatrix*vec4(iP.xyz,1.); vec2 px=floor((c.xy*.5+.5)*uVP+.5), off=(position.xy*bx.zw-an)*uZ; float s=iP.x+iP.z+iP.w+iF.w*off.x/(uZ*${PPU.toFixed(1)})*1.41421; vU=(bx.xy+position.xy*bx.zw)/uAt; vC=iC; vA=iF.y; vH=iF.z; vF=uFowOn>.5?textureLod(uFow,iP.xz/uN,0.).rg:vec2(1.); gl_Position=vec4((px+off)/uVP*2.-1.,1.-2.*(s+4.)/(2.*uN+12.),1.); }`;
const FS = (body) =>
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
const srgb = {};
export const teamS = (c) =>
  (srgb[c] ||= (() => {
    const n = parseInt(c.slice(1), 16);
    return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
  })());

export class Sprites {
  // layer: draw order. unit: also draw a silhouette where hidden behind scenery.
  constructor(scene, atlas, layer, { unit = false, flat = false, shadow = true } = {}) {
    this.at = atlas;
    this.scene = scene;
    this.n = 0;
    this.cap = 0;
    const mk = (fs, o = {}) =>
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
    this.meshes = [];
    const add = (m, ord) => {
      const x = new THREE.Mesh(undefined, m);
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
    }
    this.grow(32);
  }

  grow(cap) {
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
      if (old) {
        b.array.set(old[i].array);
      }
      g.setAttribute(['iP', 'iF', 'iC'][i], b);
      return b;
    });
    if (this.g) {
      this.g.dispose();
    }
    this.g = g;
    this.cap = cap;
    for (const m of this.meshes) {
      m.geometry = g;
    }
  }

  begin() {
    this.n = 0;
  }

  add(x, y, z, frame, c = [1, 1, 1], bias = 0, alpha = 1, flash = 0, slope = 0) {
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

  end() {
    this.g.instanceCount = this.n;
    for (const m of this.meshes) {
      m.visible = this.n > 0;
    }
    if (this.n) {
      for (const b of this.a) {
        b.clearUpdateRanges();
        b.addUpdateRange(0, this.n * b.itemSize);
        b.needsUpdate = true;
      }
    }
  }

  dispose() {
    for (const m of this.meshes) {
      this.scene.remove(m);
      m.material.dispose();
    }
    this.g.dispose();
  }
}

// ---------------------------------------------------------------- command-panel icons
let ir = null;
const icons = {};

export function icon(kind, type, color = '#c62f1f', style = 'iron') {
  const key = kind + type + color + style;
  if (icons[key]) {
    return icons[key];
  }
  if (!ir) {
    let r;
    try {
      r = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
    } catch {
      return (icons[key] =
        'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==');
    } // no 3D graphics here: starting a battle says so
    r.setSize(128, 128);
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = 1.25;
    const sc = new THREE.Scene();
    const sun = new THREE.DirectionalLight('#ffeccc', 3.4);
    sun.position.set(2.5, 4, 3.5);
    sc.add(sun, new THREE.HemisphereLight('#c4dcf2', '#7a6440', 1.7));
    ir = {
      r,
      sc,
      cam: new THREE.PerspectiveCamera(24, 1, 0.1, 60),
      mat: unitMaterial({}),
      dep: depthMaterial(),
    };
  }
  const g =
    kind === 'u' ? unitGeo(type) : kind === 'b' ? buildingGeo(type, style) : natureGeo(type, 0);
  const b = new Batch(g, ir.mat, ir.dep, ir.sc, 1, false);
  const air = UNITS[type]?.domain === 'air';
  b.begin();
  b.add(
    0,
    0,
    0,
    kind === 'u' ? 0.75 : 0.7,
    1,
    air ? 1.2 : 0.9,
    kind === 'u' ? 0.55 : 0,
    0,
    type === 'villager' ? 3 : 0,
    col(color),
    1e3,
    1.5,
  );
  b.end();
  const B = g.boundingBox;
  const lo = Math.max(-0.2, B.min.y);
  const h = B.max.y - lo;
  const foot = kind === 'u' && !air && UNITS[type]?.domain !== 'water' && B.max.z - B.min.z > 1.4;
  const cy = foot ? B.max.y * 0.6 : (B.max.y + lo) / 2;
  const rad =
    kind === 'b'
      ? Math.max(h * 0.62, (B.max.x - B.min.x) * 0.66)
      : foot
        ? Math.max(0.7, B.max.y * 0.62)
        : Math.max(h * 0.56, (B.max.z - B.min.z) * 0.4);
  const cx = foot ? 0.18 * B.max.z : 0;
  const d = rad / Math.tan((12 * Math.PI) / 180);
  ir.cam.position.set(cx, cy + d * (kind === 'b' ? 0.55 : air ? 0.5 : 0.2), d);
  ir.cam.lookAt(cx, cy, cx * 0.5);
  const t = UNI.uTime.value;
  UNI.uTime.value = 1;
  ir.r.render(ir.sc, ir.cam);
  UNI.uTime.value = t;
  ir.sc.remove(b.mesh);
  b.mesh.dispose();
  const url = ir.r.domElement.toDataURL('image/png');
  if (!ir.r.getContext().isContextLost()) {
    icons[key] = url;
  }
  return url;
}
