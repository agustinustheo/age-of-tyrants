// 2.5D view of a World: fixed isometric orthographic camera, painted terrain,
// sprite units and buildings sorted by their ground position. Never changes the simulation.
import * as THREE from '../vendor/three.module.js';
import { Geo, U as UNI, NOISE, mix, col } from './geo.js';
import { UNITS, BUILDINGS, FACTIONS, MAPS } from './data.js';
import { TER, WATER_Y, noise2 } from './map.js';
import {
  PPU,
  RIGHT,
  UP,
  FWD,
  SUN,
  TOS,
  VIEW,
  initSprites,
  bakeUnit,
  bakeBuilding,
  bakeNature,
  Sprites,
  F,
  BF,
  PER,
  WALK,
  ATK,
  DIE,
  teamS,
} from './sprites.js';
import { SIZE } from './models.js';

export { icon, teamS } from './sprites.js';

const BIOME = {
  steppe: {
    g: '#657a37',
    g2: '#87893f',
    dirt: '#8f6c3e',
    sand: '#c4a468',
    forest: '#565a2b',
    rock: '#7b7263',
    deep: '#1c4a60',
    shal: '#4c8f92',
    tuft: ['#c9b24e', '#a9a040', '#8c9138'],
    dens: 1.1,
    trees: ['oak', 'oak', 'oak', 'redwood', 'fern'],
  },
  forest: {
    g: '#4f7030',
    g2: '#6d8839',
    dirt: '#7c6039',
    sand: '#bb9f6c',
    forest: '#3d4a24',
    rock: '#77756b',
    deep: '#16405a',
    shal: '#3c838e',
    tuft: ['#8fa345', '#6f8a38', '#b0a84c'],
    dens: 0.9,
    trees: ['oak', 'redwood', 'redwood', 'fern', 'oak'],
  },
  desert: {
    g: '#cda460',
    g2: '#dab672',
    dirt: '#b98549',
    sand: '#dcc188',
    forest: '#a5854a',
    rock: '#a87d50',
    deep: '#1a5670',
    shal: '#4fa5a4',
    tuft: ['#b9a04e', '#9c8f45', '#c9ad62'],
    dens: 0.22,
    trees: ['palm', 'palm', 'fern', 'palm', 'fern'],
  },
  snow: {
    g: '#d6e0e8',
    g2: '#bfced9',
    dirt: '#8f8a80',
    sand: '#aeb2ae',
    forest: '#a4b2b4',
    rock: '#6f7880',
    deep: '#1c3f5c',
    shal: '#6a9fb6',
    tuft: ['#a89f7a', '#c3bda0', '#8d8a6c'],
    dens: 0.25,
    trees: ['pine', 'pine', 'pine', 'pine', 'pine'],
  },
};

const FLY = 3.2;
const D4 = Math.PI / 4;

// hip heights: how far one walk cycle carries each creature
const HIP = {
  breacher: 0.7,
  spinethrower: 0.72,
  powderback: 0.6,
  siegeWarden: 1.9,
  marshRanger: 0.5,
};

const hip = (t) => HIP[t] || (SIZE[t] && UNITS[t].domain !== 'water' ? SIZE[t] : 0.38); // how long a unit's legs are, for the pace of its stride
const WHITE = [1, 1, 1];

const LOAD = {
  berry: 'haulBerries',
  farm: 'haulGrain',
  carcass: 'haulMeat',
  f: 'haulBerries',
  w: 'haulWood',
  g: 'haulGold',
  s: 'haulStone',
  tree: 'haulWood',
  gold: 'haulGold',
  stone: 'haulStone',
};

export class View {
  constructor(canvas) {
    const r = (this.r = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: 'high-performance',
    }));
    r.setClearColor('#000');
    r.sortObjects = true;
    initSprites(r);
    canvas.addEventListener('webglcontextrestored', () => this.repaint()); // phones drop the graphics of a tab in the background
    this.scene = new THREE.Scene();
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 700);
    this.zoom = 1;
    this.tx = this.tz = 48;
    this.shake = 0;
    this.sp = {};
    this.world = null;
    this.vis = [];
    this.rs = new Map();
    this.corpses = [];
    this.fellers = [];
    this.ruins = [];
    this.v = new THREE.Vector3();
    this.parts();
    this.rings();
    this.resize();
  }

  // one canvas pixel per CSS pixel: sprites stay pixel-exact on every display
  resize(w = innerWidth, h = innerHeight) {
    this.w = w;
    this.h = h;
    this.r.setPixelRatio(1);
    this.r.setSize(w, h, false);
    VIEW.uVP.value.set(w, h);
  }

  start(world, me) {
    this.stopWorld();
    this.world = world;
    this.me = me;
    const N = world.N;
    this.biome = MAPS[world.map.kind].biome;
    const B = (this.B = BIOME[this.biome]);
    this.group = new THREE.Group();
    this.scene.add(this.group);
    UNI.uN.value = N;
    UNI.uFowOn.value = 1;
    this.fowA = new Uint8Array(N * N * 4);
    this.fowT = new THREE.DataTexture(this.fowA, N, N, THREE.RGBAFormat);
    this.fowT.magFilter = this.fowT.minFilter = THREE.LinearFilter;
    UNI.uFow.value = this.fowT;
    this.fowF = new Float32Array(N * N * 2);
    this.fow(1);
    this.terrain(world, B);
    this.water(world, B);
    this.scatter(world, B);
    const s = world.map.starts[me - 1] || world.map.starts[0];
    this.tx = s.x;
    this.tz = s.z + 1;
  }

  stopWorld() {
    if (this.group) {
      this.group.traverse((o) => {
        if (o.geometry) {
          o.geometry.dispose();
          o.material.dispose();
        }
      });
      this.scene.remove(this.group);
      this.group = null;
    }
    for (const k in this.sp) {
      this.sp[k].dispose();
    }
    this.sp = {};
    this.rs.clear();
    this.corpses = [];
    this.fellers = [];
    this.ruins = [];
    this.P.length = 0;
    this.world = null;
    const L = Object.values(View.sheets);
    if (L.reduce((t, a) => t + a.W * a.H * 4, 0) > 2.5e8) {
      for (const a of L) {
        a.rt.dispose();
        a.tab.dispose();
      }
      View.sheets = {};
    }
  }

  repaint() {
    for (const k in this.sp) {
      this.sp[k].dispose();
    }
    this.sp = {};
    for (const a of Object.values(View.sheets)) {
      a.rt.dispose();
      a.tab.dispose();
    }
    View.sheets = {};
  }

  // Sprite sheets are baked on first use and kept for the session.
  static sheets = {};

  sheet(key, make, layer, o) {
    return (this.sp[key] ||= (() => {
      const s = new Sprites(this.scene, (View.sheets[key] ||= make()), layer, o);
      return s;
    })());
  }

  unitS(t, vr = 0) {
    const d = (UNITS[t] || UNITS.villager).domain;
    return this.sheet('u' + t + vr, () => bakeUnit(t, vr), d === 'air' ? 9 : 7, {
      unit: d !== 'air' && d !== 'water',
      shadow: d !== 'air' && d !== 'water',
    });
  }

  bldS(t, st, rot) {
    return this.sheet(
      'b' + t + st + (rot ? 1 : 0),
      () => bakeBuilding(t, st, rot),
      BUILDINGS[t].walk ? 2 : 5,
      { flat: BUILDINGS[t].walk },
    );
  }

  natS(k, v) {
    return this.sheet('n' + k + v, () => bakeNature(k, v), k === 'tuft' ? 3 : 5, {
      flat: k === 'tuft',
      shadow: k !== 'tuft' && k !== 'fish',
    });
  }

  // ------------------------------------------------------------ painted ground
  terrain(w, B) {
    const N = w.N;
    const S = 2;
    const V = N * S + 1;
    const pos = new Float32Array(V * V * 3);
    const c = new Float32Array(V * V * 3);
    const Fz = noise2(w.cfg.seed % 9973);
    const ter = w.map.ter;
    const pal = [
      B.g,
      B.dirt,
      B.sand,
      mix(B.sand, B.shal, 0.4),
      mix(B.dirt, B.deep, 0.65),
      B.forest,
    ].map(col);
    const g2 = col(B.g2);
    const rk = col(B.rock);
    for (let j = 0; j < V; j++) {
      for (let i = 0; i < V; i++) {
        const x = i / S;
        const z = j / S;
        const k = (j * V + i) * 3;
        const h = w.height(x, z);
        pos[k] = x;
        pos[k + 1] = h;
        pos[k + 2] = z;
        const o = [0, 0, 0];
        let W = 0;
        for (const [a, b] of [
          [-0.4, -0.4],
          [0.4, -0.4],
          [-0.4, 0.4],
          [0.4, 0.4],
          [0, 0],
        ]) {
          const u = x + a + (Fz(x * 0.8 + 9, z * 0.8, 2) - 0.5) * 1.5;
          const v = z + b + (Fz(x * 0.8, z * 0.8 + 9, 2) - 0.5) * 1.5;
          const q = Math.max(0, Math.min(N - 1, u | 0));
          const p = Math.max(0, Math.min(N - 1, v | 0));
          const t = ter[p * N + q];
          const P = pal[t];
          const m = t === 0 ? Fz(x * 0.16, z * 0.16, 3) : 0;
          for (let d = 0; d < 3; d++) {
            o[d] +=
              t === 0 ? P[d] + (g2[d] - P[d]) * Math.min(1, Math.max(0, (m - 0.35) * 3)) : P[d];
          }
          W++;
        }
        const sl = Math.hypot(w.height(x + 0.5, z) - h, w.height(x, z + 0.5) - h);
        const s = h > 0.2 ? Math.min(0.8, Math.max(0, (sl - 0.2) * 6)) : 0;
        for (let d = 0; d < 3; d++) {
          c[k + d] = (o[d] / W) * (1 - s) + rk[d] * s;
        }
      }
    }
    const idx = new Uint32Array((V - 1) * (V - 1) * 6);
    let q = 0;
    for (let j = 0; j < V - 1; j++) {
      for (let i = 0; i < V - 1; i++) {
        const a = j * V + i;
        const b = a + 1;
        const d = a + V;
        const e = d + 1;
        idx[q++] = a;
        idx[q++] = d;
        idx[q++] = b;
        idx[q++] = b;
        idx[q++] = d;
        idx[q++] = e;
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    g.setIndex(new THREE.BufferAttribute(idx, 1));
    g.computeVertexNormals();
    const m = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        ...UNI,
        uS: { value: SUN },
        uKind: { value: this.biome === 'desert' ? 1 : this.biome === 'snow' ? 2 : 0 },
      },
      vertexShader:
        'attribute vec3 color;varying vec3 vW,vN,vC;void main(){vW=position;vN=normal;vC=color;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec3 vW,vN,vC; uniform vec3 uS; uniform int uKind; ${NOISE} ${TOS}
      float h2(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
      void main(){ if(vW.y<-.2&&max(vW.x,vW.z)-1.2247*(vW.y+.2)>uN) discard; vec2 q=vW.xz, g=floor(q*28.)/28.; vec3 c=vC; float a=n3(vec3(q*.9,1.)), b=n3(vec3(g*6.,4.)), s=n3(vec3(g.x*22.-g.y*3.,g.y*9.+g.x*3.,7.)), p=h2(floor(q*28.));
        if(uKind==0) c*=.52+.22*a+.30*b+.34*s+.16*(p-.5)+.16*step(.93,p); else if(uKind==1){ float r=sin((q.x*.8+q.y*2.2+n3(vec3(q*.5,2.))*5.)*4.); c*=.80+.14*a+.12*b+.08*s+.055*r+.08*(p-.5); } else { c*=.84+.12*b+.08*s+.05*(p-.5); c=mix(c,c*vec3(.8,.9,1.05),(1.-a)*.7); }
        c*=mix(1.,.6,smoothstep(.02,-.24,vW.y)); float l=max(0.,dot(normalize(vN),uS))/uS.y; c*=.32+.68*pow(l,1.7); c=toS(c*1.05); c=floor(c*36.+.5)/36.; gl_FragColor=vec4(fow(c,q),1.); }`,
    });
    const mesh = new THREE.Mesh(g, m);
    mesh.frustumCulled = false;
    mesh.renderOrder = 0;
    this.group.add(mesh);
  }

  water(w, B) {
    if (!w.map.ter.some((t) => t === TER.WATER || t === TER.SHALLOW)) {
      return;
    }
    const V = w.N + 1;
    const d = new Uint8Array(V * V * 4);
    for (let i = 0; i < V * V; i++) {
      d[i * 4] = Math.max(0, Math.min(255, ((w.map.hgt[i] + 1.2) / 1.6) * 255));
      d[i * 4 + 3] = 255;
    }
    const T = new THREE.DataTexture(d, V, V, THREE.RGBAFormat);
    T.magFilter = T.minFilter = THREE.LinearFilter;
    T.needsUpdate = true;
    const g = new THREE.PlaneGeometry(w.N, w.N);
    g.rotateX(-Math.PI / 2);
    g.translate(w.N / 2, WATER_Y, w.N / 2);
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthTest: false,
      depthWrite: false,
      uniforms: {
        ...UNI,
        uH: { value: T },
        uDeep: { value: new THREE.Color(B.deep) },
        uShal: { value: new THREE.Color(B.shal) },
        uIce: { value: this.biome === 'snow' ? 1 : 0 },
      },
      vertexShader:
        'varying vec3 vW;void main(){vW=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
      fragmentShader: `varying vec3 vW; uniform sampler2D uH; uniform vec3 uDeep,uShal; uniform float uIce; ${NOISE} ${TOS}
      void main(){ vec2 p=floor(vW.xz*28.)/28.; float h=texture2D(uH,(vW.xz+.5)/(uN+1.)).r*1.6-1.2, dp=clamp((-.2-h)/.85,0.,1.), t=floor(uTime*7.)/7.; float a=n3(vec3(p.x*1.6+p.y*.6+t*.2,p.y*3.4-p.x*.8+t*.3,t*.25)), b=n3(vec3(p.x*5.-t*.5,p.y*9.+t*.4,t*.5)); vec3 c=mix(uShal,uDeep,smoothstep(.05,.85,dp)); c*=.66+.5*a+.28*b; c+=vec3(.42,.52,.52)*smoothstep(.76,.88,a*.55+b*.45)*.26;
      float fo=smoothstep(.22,.0,dp+(.5-a)*.18+sin(t*1.1+n3(vec3(p*.6,1.))*9.)*.04); fo*=step(.5,n3(vec3(p*7.,t*.4))+fo*.32); c=mix(c,vec3(.86,.92,.9),fo*.8); if(uIce>.5){ float ic=step(dp+(n3(vec3(p*.9,3.))-.5)*.7,.32); c=mix(c,vec3(.6,.74,.82)*(.8+.3*n3(vec3(p*4.,1.))),ic*.85); }
      c=toS(c*1.1); c=floor(c*36.+.5)/36.; float al=mix(.45,.96,smoothstep(0.,.55,dp)); al=max(al,fo*.85)*smoothstep(-.02,.03,-.2-h+.015); vec4 f=texture2D(uFow,vW.xz/uN); al=mix(1.,al,smoothstep(.15,.85,f.r)); gl_FragColor=vec4(fow(c,vW.xz),al); }`,
    });
    const mesh = new THREE.Mesh(g, m);
    mesh.frustumCulled = false;
    mesh.renderOrder = 1;
    this.group.add(mesh);
  }

  scatter(w, B) {
    // grass tufts, reeds and pebbles, kept per 8x8 chunk
    this.tufts = [];
    const N = w.N;
    const C = 8;
    const cs = B.tuft.map(teamS);
    const Fz = noise2(77);
    let s = w.cfg.seed | 1;
    const R = () => (s = Math.imul(s, 48271) & 0x7fffffff) / 0x7fffffff;
    for (let cz = 0; cz < N; cz += C) {
      for (let cx = 0; cx < N; cx += C) {
        const L = [];
        for (let z = cz; z < Math.min(N, cz + C); z++) {
          for (let x = cx; x < Math.min(N, cx + C); x++) {
            const t = w.map.ter[z * N + x];
            if (t === TER.WATER || t === TER.SAND) {
              continue;
            }
            const n = Fz(x * 0.14, z * 0.14, 2);
            const k =
              t === TER.SHALLOW
                ? 0.35
                : t === TER.DIRT
                  ? 0.3
                  : t === TER.FOREST
                    ? 0.5
                    : Math.max(0, (n - 0.3) * 2.6);
            let q = B.dens * k;
            while (q > 0) {
              if (R() < q) {
                const X = x + R();
                const Z = z + R();
                const peb = 0;
                L.push([
                  X,
                  peb ? w.height(X, Z) : t === TER.SHALLOW ? -0.28 : w.height(X, Z),
                  Z,
                  peb ? 'rock' : 'tuft',
                  (R() * 3) | 0,
                  t === TER.SHALLOW ? teamS('#6f8a3c') : cs[(R() * 3) | 0],
                ]);
              }
              q--;
            }
          }
        }
        if (L.length) {
          this.tufts.push({ L, x: cx + C / 2, z: cz + C / 2 });
        }
      }
    }
  }

  fow(k) {
    const w = this.world;
    const p = w.players[this.me];
    const n = w.N * w.N;
    const G = this.fowF;
    const a = this.fowA;
    const v = p.vis;
    const e = p.exp;
    const all = this.reveal;
    for (let i = 0; i < n; i++) {
      const E = all || e[i] ? 1 : 0;
      const L = all || v[i] ? 1 : 0;
      G[i * 2] += (E - G[i * 2]) * k;
      G[i * 2 + 1] += (L - G[i * 2 + 1]) * k;
      a[i * 4] = G[i * 2] * 255;
      a[i * 4 + 1] = G[i * 2 + 1] * 255;
    }
    this.fowT.needsUpdate = true;
  }

  // ------------------------------------------------------------ camera and picking
  camera() {
    const c = this.cam;
    const z = PPU * this.zoom;
    const w = this.w;
    const h = this.h;
    const y = 0;
    const sh = this.shake > 0.01 ? this.shake : 0;
    this.shake *= 0.84;
    VIEW.uZ.value = this.zoom;
    const snap = (v) => Math.round(v * z) / z;
    const a = snap(this.tx * RIGHT[0] + this.tz * RIGHT[2] + (Math.random() - 0.5) * sh * 0.3);
    const b = snap(
      this.tx * UP[0] + y * UP[1] + this.tz * UP[2] + (Math.random() - 0.5) * sh * 0.3,
    );
    this.ca = a;
    this.cb = b;
    c.left = -(w / 2) / z;
    c.right = c.left + w / z;
    c.top = h / 2 / z;
    c.bottom = c.top - h / z;
    c.position.set(
      RIGHT[0] * a + UP[0] * b - FWD[0] * 300,
      RIGHT[1] * a + UP[1] * b - FWD[1] * 300,
      RIGHT[2] * a + UP[2] * b - FWD[2] * 300,
    );
    c.quaternion.setFromRotationMatrix(
      new THREE.Matrix4().makeBasis(
        new THREE.Vector3(...RIGHT),
        new THREE.Vector3(...UP),
        new THREE.Vector3(-FWD[0], -FWD[1], -FWD[2]),
      ),
    );
    c.updateProjectionMatrix();
    c.updateMatrixWorld();
    this.corners = [
      [0, 0],
      [w, 0],
      [w, h],
      [0, h],
    ].map(([p, q]) => {
      const g = this.flat(p, q, 0);
      return [g.x, g.z];
    });
    const U = this.corners.map((k) => k[0] - k[1]);
    const V = this.corners.map((k) => k[0] + k[1]);
    this.u0 = Math.min(...U);
    this.u1 = Math.max(...U);
    this.v0 = Math.min(...V);
    this.v1 = Math.max(...V);
  }

  ray(mx, my) {
    const z = PPU * this.zoom;
    const a = this.ca + (mx - this.w / 2) / z;
    const b = this.cb - (my - this.h / 2) / z;
    return [0, 1, 2].map((i) => RIGHT[i] * a + UP[i] * b);
  }

  flat(mx, my, y) {
    const o = this.ray(mx, my);
    const t = (y - o[1]) / FWD[1];
    return { x: o[0] + FWD[0] * t, z: o[2] + FWD[2] * t };
  }

  ground(mx, my) {
    let g = this.flat(mx, my, 0);
    for (let i = 0; i < 6; i++) {
      g = this.flat(mx, my, Math.max(WATER_Y, this.world.height(g.x, g.z)));
    }
    return g;
  }

  screen(x, y, z) {
    const k = PPU * this.zoom;
    return [
      this.w / 2 + (x * RIGHT[0] + z * RIGHT[2] - this.ca) * k,
      this.h / 2 - (x * UP[0] + y * UP[1] + z * UP[2] - this.cb) * k,
    ];
  }

  inView(x, z, m = 2) {
    const u = x - z;
    const v = x + z;
    return u > this.u0 - m && u < this.u1 + m && v > this.v0 - m && v < this.v1 + m * 2;
  }

  // Is this building's own picture under the pointer? The first question about a frame copies its outline from the sprite sheet.
  drawn(q, mx, my) {
    const at = q.s.at;
    const T = at.tab.image.data;
    const i = q.f * 4;
    const w = T[i + 2];
    const h = T[i + 3];
    const [sx, sy] = this.screen(q.x, q.y, q.z);
    const u = Math.floor((mx - Math.floor(sx + 0.5)) / this.zoom + T[(at.n + q.f) * 4]);
    const v = Math.floor(
      (this.h - my - Math.floor(this.h - sy + 0.5)) / this.zoom + T[(at.n + q.f) * 4 + 1],
    );
    if (u < 0 || v < 0 || u >= w || v >= h) {
      return false;
    }
    const M = (at.solid ||= {});
    if (!M[q.f]) {
      const b = new Uint8Array(w * h * 4);
      const m = (M[q.f] = new Uint8Array(w * h));
      this.r.readRenderTargetPixels(at.rt, T[i], T[i + 1], w, h, b);
      for (let k = 0; k < m.length; k++) {
        m[k] = b[k * 4 + 3] >= 115 ? 1 : 0;
      }
    }
    return !!M[q.f][v * w + u];
  }

  // what is under the pointer; units come first, also when something hides them. skip(e) leaves things out.
  pick(mx, my, grow = 0, skip = null) {
    const o = this.ray(mx, my).map((v, i) => v - FWD[i] * 300);
    let best = null;
    let bs = 1e9;
    let gr = null;
    for (const q of this.vis) {
      if (skip && skip(q.e)) {
        continue;
      }
      if (q.s) {
        const s = (q.x - o[0]) * FWD[0] + (q.y - o[1]) * FWD[1] + (q.z - o[2]) * FWD[2] + q.k * 40;
        if (s >= bs) {
          continue;
        }
        if (!this.drawn(q, mx, my)) {
          gr ||= this.ground(mx, my);
          if (Math.abs(gr.x - q.x) > q.r || Math.abs(gr.z - q.z) > q.d) {
            continue;
          }
        }
        bs = s;
        best = q.e;
        continue;
      }
      const g = q.k === 0 ? grow : 0;
      let a = 0;
      let b = 1e9;
      for (const [p, v, l, h] of [
        [o[0], FWD[0], q.x - q.r - g, q.x + q.r + g],
        [o[1], FWD[1], q.y, q.y + q.h + g],
        [o[2], FWD[2], q.z - q.d - g, q.z + q.d + g],
      ]) {
        let t0 = (l - p) / v;
        let t1 = (h - p) / v;
        if (t0 > t1) {
          [t0, t1] = [t1, t0];
        }
        a = Math.max(a, t0);
        b = Math.min(b, t1);
      }
      if (a > b) {
        continue;
      }
      const s = a + q.k * 40;
      if (s < bs) {
        bs = s;
        best = q.e;
      }
    }
    return best;
  }

  unitY(u, x, z) {
    const d = UNITS[u.type];
    const h = this.world.height(x, z);
    return d.domain === 'air'
      ? Math.max(h, 0) + FLY
      : d.domain === 'water'
        ? WATER_Y
        : d.domain === 'amph' && h < -0.45
          ? WATER_Y - 0.22 * (d.r / 0.7)
          : h;
  }

  center(x, z) {
    const N = this.world.N;
    this.tx = Math.max(1, Math.min(N - 1, x));
    this.tz = Math.max(1, Math.min(N - 1, z));
  }

  tree(v) {
    const T = this.B.trees;
    return [T[((v * 97) | 0) % T.length], ((v * 31) | 0) % 3];
  }

  // ------------------------------------------------------------ frame
  frame(alpha, dt, ui = {}) {
    const w = this.world;
    if (!w) {
      return;
    }
    UNI.uTime.value += dt;
    const t = UNI.uTime.value;
    const N = w.N;
    const P = w.players;
    const me = this.me;
    const exp = P[me].exp;
    const sel = ui.sel || new Set();
    this.camera();
    this.fow(Math.min(1, dt * 5));
    this.vis.length = 0;
    for (const k in this.sp) {
      this.sp[k].begin();
    }
    this.ring.begin();
    this.sq.begin();
    this.blob.begin();
    for (const c of this.tufts) {
      if (this.inView(c.x, c.z, 6)) {
        for (const [x, y, z, k, v, cc] of c.L) {
          if (!w.occ[(z | 0) * N + (x | 0)]) {
            this.natS(k, v).add(x, y, z, 0, cc);
          }
        }
      }
    }
    for (const r of w.ress) {
      if (!this.inView(r.x, r.z, 3)) {
        continue;
      }
      if (!this.reveal && !exp[(r.z | 0) * N + (r.x | 0)]) {
        continue;
      }
      const v = r.v;
      const y = r.type === 'fish' ? WATER_Y : w.height(r.x, r.z);
      if (r.type === 'tree') {
        const [k, n] = this.tree(v);
        this.natS(k, n).add(
          r.x + (v - 0.5) * 0.3,
          y,
          r.z + (((v * 7) % 1) - 0.5) * 0.3,
          0,
          WHITE,
          v * 0.01,
        );
        this.vis.push({ e: r, k: 1, x: r.x, y, z: r.z, r: 0.3, d: 0.3, h: 1.6 });
      } else if (r.type === 'carcass') {
        const s = this.unitS(r.a);
        const k = ((Math.round((r.dir || 0) / D4) % 8) + 8) % 8;
        s.add(r.x, y, r.z, k * PER + F.die + DIE - 1, [0.75, 0.6, 0.5], -0.2);
        this.vis.push({ e: r, k: 0.5, x: r.x, y, z: r.z, r: 0.5, d: 0.5, h: 0.5 });
      } else {
        const k = { berry: 'bush', gold: 'gold', stone: 'stone', fish: 'fish', relic: 'relic' }[
          r.type
        ];
        const n = ((v * 31) | 0) % 3;
        this.natS(k, n).add(
          r.x,
          y,
          r.z,
          r.type === 'fish' ? ((t * 2 + v * 9) | 0) % 4 : 0,
          WHITE,
          v * 0.01,
        );
        this.vis.push({
          e: r,
          k: r.type === 'relic' ? 0.2 : 0.6,
          x: r.x,
          y: y - 0.1,
          z: r.z,
          r: 0.5,
          d: 0.5,
          h: 0.6,
        });
      }
      if (sel.has(r.id)) {
        this.ring.add(r.x, Math.max(y, WATER_Y), r.z, 0.55, '#ffffff');
      }
    }
    for (const b of (this.ruins = this.ruins.filter((b) => (b.t += dt) < 14))) {
      if (this.inView(b.x, b.z, 5)) {
        this.bldS(b.type, b.st, b.rot).add(
          b.x,
          b.y,
          b.z,
          BF.rubble,
          [0.35, 0.3, 0.27],
          -b.w / 2,
          Math.min(1, (14 - b.t) / 4),
        );
      }
    }
    for (const b of w.blds) {
      if (!this.inView(b.x, b.z, 5 + b.w)) {
        continue;
      }
      const seen = this.reveal || w.sees(me, b);
      if (!seen && !(b.known & (1 << me))) {
        continue;
      }
      const d = BUILDINGS[b.type];
      const p = P[b.owner];
      const st = FACTIONS[p.faction].style;
      const y = d.water ? 0 : w.height(b.x, b.z);
      const hurt = w.tick - (b.lastHit ?? -99) < 3 ? 0.3 : 0;
      const fr = b.done
        ? b.type === 'mill'
          ? BF.spin + (((t * 5 + b.id) | 0) % 8)
          : BF.full
        : b.prog < 0.25
          ? BF.s1
          : b.prog < 0.6
            ? BF.s2
            : BF.s3;
      const S = this.bldS(b.type, st, b.rot);
      S.add(
        b.x,
        y,
        b.z,
        fr,
        teamS(p.color),
        (b.id % 32) * 0.001,
        1,
        hurt,
        b.w > b.d ? 1 : b.d > b.w ? -1 : 0,
      );
      this.vis.push({
        e: b,
        s: S,
        f: fr,
        k: d.walk ? 1.2 : 1,
        x: b.x,
        y,
        z: b.z,
        r: b.w / 2,
        d: b.d / 2,
        h: b.done ? d.h * 0.85 : 0.6,
      });
      if (sel.has(b.id)) {
        this.sq.add(
          b.x,
          y,
          b.z,
          b.w + 0.1,
          b.owner === me ? '#ffffff' : w.foe(me, b.owner) ? '#ff5a43' : '#ffe27a',
          b.d + 0.1,
        );
      }
      if (b.done && seen && !d.walk && b.hp < b.max * 0.7) {
        const f = 1 - b.hp / b.max;
        if (Math.random() < dt * 16 * f) {
          const X = b.x + (Math.random() - 0.3) * b.w * 0.6;
          const Z = b.z + (Math.random() - 0.3) * b.d * 0.6;
          const Y = y + d.h * (0.25 + Math.random() * 0.4);
          this.puff(X, Y, Z, 'fire');
          if (Math.random() < 0.6) {
            this.puff(X, Y + 0.3, Z, 'smoke');
          }
        }
      } else if (b.done && seen && b.type === 'blacksmith' && Math.random() < dt * 3) {
        this.puff(b.x - 0.6, y + 1.7, b.z - 0.55, 'smoke');
      } else if (
        b.done &&
        seen &&
        st === 'pale' &&
        ['castle', 'shrine', 'tc'].includes(b.type) &&
        Math.random() < dt * 4
      ) {
        this.puff(b.x + (Math.random() - 0.5) * b.w, y + 0.3, b.z + b.d * 0.5, 'ghost');
      }
    }
    const live = this.rs;
    for (const u of w.units) {
      if (u.inside || u.dead) {
        continue;
      }
      const x = u.px + (u.x - u.px) * alpha;
      const z = u.pz + (u.z - u.pz) * alpha;
      const d = UNITS[u.type];
      const air = d.domain === 'air';
      const sea = d.domain === 'water';
      let s = live.get(u.id);
      if (!s) {
        live.set(
          u.id,
          (s = { ph: Math.random() * 6, k: -1, y: null, n: Math.random() * 10, mv: 0 }),
        );
      }
      s.seen = t;
      const sp = u.mv ? Math.hypot(u.x - u.px, u.z - u.pz) / 0.05 : 0;
      s.mv += (Math.min(1, sp / (d.speed * 0.5)) - s.mv) * Math.min(1, dt * 12);
      s.ph += air
        ? dt * (d.r > 0.8 ? 4 : 6.5)
        : sea
          ? dt * (0.6 + sp * 2.4)
          : (dt * (ui.speed || 1) * sp * 2.75) / hip(u.type);
      if (!this.inView(x, z, 4 + d.h)) {
        continue;
      }
      if (!this.reveal && u.owner !== me && !w.sees(me, u)) {
        continue;
      }
      const raw = u.dir / D4;
      let k = s.k;
      if (k < 0 || Math.abs(((((raw - k) % 8) + 12) % 8) - 4) > 0.62) {
        k = s.k = ((Math.round(raw) % 8) + 8) % 8;
      } // hysteresis stops direction flicker
      const Y = this.unitY(u, x, z);
      s.y = s.y === null ? Y : s.y + (Y - s.y) * Math.min(1, dt * 9);
      const y =
        s.y + (air ? Math.sin(t * 1.3 + s.n) * 0.1 : sea ? Math.sin(t * 1.4 + s.n) * 0.025 : 0);
      const p = P[u.owner];
      const o = u.ord;
      let vr = 0;
      if (u.type === 'villager' && o) {
        vr =
          o.t === 'build' || o.t === 'repair'
            ? 3
            : o.t === 'gather'
              ? { tree: 1, gold: 2, stone: 2, berry: 4, farm: 4, carcass: 5 }[o.res] || 0
              : o.t === 'attack'
                ? 5
                : 0;
      }
      if (u.relic) {
        vr = 6;
      }
      let look = u.type;
      if (
        look === 'villager' &&
        u.carry?.n >= 1 &&
        u.sw < 0 &&
        (!o || o.ph === 'drop' || o.t === 'move' || o.t === 'deposit' || o.t === 'garrison')
      ) {
        look = LOAD[u.carry.r] || LOAD[u.carry.k];
        vr = 0;
      } // on the way home with a load
      const wk = F.walk + ((((((s.ph / 6.2832) * WALK) | 0) % WALK) + WALK) % WALK);
      const fr =
        k * PER +
        (u.sw >= 0 && s.mv < 0.5
          ? F.atk + Math.min(ATK - 1, (((u.sw + alpha * 0.05) / 0.75) * ATK) | 0)
          : s.mv > 0.15 || air || u.type === 'tideRider'
            ? wk
            : F.idle);
      const fl = w.tick - (u.lastHit ?? -99) < 3 ? 0.45 : 0;
      const tc = d.cat === 'animal' && !u.owner ? [0.6, 0.5, 0.4] : teamS(p.color);
      this.unitS(look, vr).add(x, y, z, fr, tc, (u.id % 64) * 0.0006, u.hid ? 0.5 : 1, fl);
      if (air) {
        this.blob.add(x, Math.max(WATER_Y, w.height(x, z)), z, d.r * 0.9, '#000000');
      }
      this.vis.push({
        e: u,
        k: 0,
        x,
        y: y - (air ? 0.3 : 0),
        z,
        r: Math.max(0.2, u.r * 0.8),
        d: Math.max(0.2, u.r * 0.8),
        h: d.h,
      });
      if (sel.has(u.id)) {
        this.ring.add(
          x,
          Math.max(WATER_Y, w.height(x, z)),
          z,
          u.r + 0.16,
          u.owner === me ? '#ffffff' : w.foe(me, u.owner) && u.owner ? '#ff5a43' : '#ffe27a',
        );
      }
      if (s.mv > 0.5 && sea && Math.random() < dt * 9) {
        this.puff(x - Math.sin(u.dir) * d.r, WATER_Y + 0.05, z - Math.cos(u.dir) * d.r, 'foam');
      } else if (s.mv > 0.6 && d.r > 0.4 && !air && !sea && Math.random() < dt * 6 * d.r) {
        this.puff(
          x - Math.sin(u.dir) * 0.3,
          y + 0.05,
          z - Math.cos(u.dir) * 0.3,
          y < WATER_Y ? 'foam' : 'dust',
        );
      }
    }
    if (live.size > w.units.length + 80) {
      for (const [k, s] of live) {
        if (t - s.seen > 4) {
          live.delete(k);
        }
      }
    }
    for (const c of (this.corpses = this.corpses.filter((c) => (c.t += dt) < 10))) {
      if (!this.inView(c.x, c.z, 5)) {
        continue;
      }
      const d = UNITS[c.type];
      const air = d.domain === 'air';
      const sea = d.domain === 'water';
      const T = air ? 0.8 : 0.5;
      const i = Math.min(DIE - 1, ((c.t / T) * DIE) | 0);
      const g = Math.max(WATER_Y, w.height(c.x, c.z));
      const f = Math.min(1, c.t / T);
      this.unitS(c.type).add(
        c.x,
        air ? g + FLY * (1 - f * f) : sea ? WATER_Y - c.t * 0.1 : g,
        c.z,
        c.k * PER + F.die + i,
        c.c,
        -0.3,
        Math.min(1, (sea ? 3 - c.t : 10 - c.t) / 2.5),
      );
    }
    for (const c of (this.fellers = this.fellers.filter((c) => (c.t += dt) < 14))) {
      if (!this.inView(c.x, c.z, 5)) {
        continue;
      }
      const y = w.height(c.x, c.z);
      if (c.t < 3) {
        this.natS(c.k, c.n).add(
          c.x,
          y,
          c.z,
          1 + Math.min(2, (c.t * 4.5) | 0),
          WHITE,
          0,
          Math.min(1, 3 - c.t),
        );
      }
      this.natS('stump', 0).add(c.x, y, c.z, 0, WHITE, -0.1);
    }
    this.missiles(alpha, w);
    this.reach = ui.rangeOf;
    if (ui.rally) {
      for (const [x, z, c] of ui.rally) {
        this.flagAt(x, z, c);
      }
    }
    if (ui.marks) {
      for (const m of ui.marks) {
        this.ring.add(
          m.x,
          Math.max(WATER_Y, w.height(m.x, m.z)),
          m.z,
          0.5 * (1 - m.t / 0.55) + 0.1,
          m.c,
        );
      }
    }
    if (ui.ghosts) {
      for (const g of ui.ghosts) {
        const d = BUILDINGS[g.type];
        const W = g.rot ? d.d : d.w;
        const D = g.rot ? d.w : d.d;
        const x = g.tx + W / 2;
        const z = g.tz + D / 2;
        const y = d.water ? 0 : w.height(x, z);
        this.bldS(g.type, FACTIONS[P[me].faction].style, g.rot).add(
          x,
          y,
          z,
          BF.full,
          teamS(P[me].color),
          0.5,
          0.65,
          g.ok ? 0 : 0.7,
        );
        this.sq.add(x, Math.max(y, WATER_Y), z, W, g.ok ? '#8dff9a' : '#ff4a35', D);
        if (d.range) {
          this.reach = [x, y, z, P[me].bs[g.type].range + W / 2];
        }
      }
    }

    for (const k in this.sp) {
      this.sp[k].end();
    }
    this.ring.end();
    this.sq.end();
    this.blob.end();
    this.stepParts(dt);
    this.r.render(this.scene, this.cam);
  }

  flagAt(x, z, c) {
    const y = Math.max(WATER_Y, this.world.height(x, z));
    this.line(x, y, z, x, y + 1, z, '#5a3a22', 2);
    const f = Math.sin(UNI.uTime.value * 5) * 0.04;
    for (let i = 0; i < 6; i++) {
      this.line(x, y + 1 - i * 0.05, z, x + 0.3, y + 0.97 - i * 0.05 + f, z - 0.3, c, 3);
    }
  }

  missiles(alpha, w) {
    this.L = this.L0 ||= [];
    this.L.length = 0;
    const P = w.players;
    const N = w.N;
    const me = this.me;
    for (const p of w.projs) {
      const k = (p.t + alpha * 0.05) / p.T;
      if (k < 0 || k > 1) {
        continue;
      }
      const at = (q) => {
        const D = Math.hypot(p.x - p.sx, p.z - p.sz);
        const arc =
          p.kind === 'bomb' || p.kind === 'fire'
            ? 0
            : p.kind === 'cannon'
              ? D * 0.06
              : D * (p.kind === 'rock' ? 0.32 : 0.14);
        return [
          p.sx + (p.x - p.sx) * q,
          p.kind === 'bomb' ? ya + (yb - ya) * q * q : ya + (yb - ya) * q + arc * 4 * q * (1 - q),
          p.sz + (p.z - p.sz) * q,
          D,
        ];
      };
      const from = w.get(p.from);
      const h0 = p.fa ? FLY - 0.2 : p.fb ? 2.2 : from ? (UNITS[from.type]?.h || 1) * 0.7 : 0.7;
      const ya = Math.max(WATER_Y, w.height(p.sx, p.sz)) + h0;
      const yb = Math.max(WATER_Y, w.height(p.x, p.z)) + (p.air ? FLY : 0.35);
      const [x, y, z, D] = at(k);
      if (!this.inView(x, z, 3)) {
        continue;
      }
      if (
        !this.reveal &&
        !P[me].vis[
          (Math.min(N - 1, Math.max(0, z)) | 0) * N + (Math.min(N - 1, Math.max(0, x)) | 0)
        ]
      ) {
        continue;
      }
      if (p.kind === 'fire') {
        this.puff(x, y, z, 'fire');
      } else if (p.kind === 'arrow' || p.kind === 'javelin') {
        const b = at(Math.max(0, k - (p.kind === 'arrow' ? 0.42 : 0.6) / Math.max(0.6, D)));
        this.line(
          b[0],
          b[1],
          b[2],
          x,
          y,
          z,
          p.kind === 'arrow' ? '#efe2bd' : '#c9a572',
          p.kind === 'arrow' ? 1.3 : 2,
        );
      } else {
        this.dots.push([
          x,
          y,
          z,
          p.kind === 'rock' ? 0.12 : 0.09,
          p.kind === 'rock' ? '#8b867c' : '#19181b',
        ]);
        if (p.kind === 'cannon' && Math.random() < 0.5) {
          this.puff(x, y, z, 'trail');
        }
        if (p.kind === 'bomb') {
          this.puff(x, y + 0.15, z, 'spark');
        }
      }
    }
  }

  line(x0, y0, z0, x1, y1, z1, c, w) {
    (this.lines ||= []).push([x0, y0, z0, x1, y1, z1, c, w]);
  }

  // ------------------------------------------------------------ simulation events
  event(e) {
    const w = this.world;
    const N = w.N;
    const see = (x, z) =>
      this.reveal ||
      w.players[this.me].vis[
        (Math.max(0, Math.min(N - 1, z)) | 0) * N + (Math.max(0, Math.min(N - 1, x)) | 0)
      ];
    if (e.x !== undefined && (!see(e.x, e.z) || !this.inView(e.x, e.z, 5))) {
      return;
    }
    const y = e.x !== undefined ? Math.max(WATER_Y, w.height(e.x, e.z)) : 0;
    const R = Math.random;
    const many = (n, k, s = 1, h = 0.3, sz) => {
      for (let i = 0; i < n; i++) {
        this.puff(e.x + (R() - 0.5) * s, y + h * (0.4 + R()), e.z + (R() - 0.5) * s, k, sz);
      }
    };
    if (e.t === 'die') {
      if (UNITS[e.type].food) {
        return;
      }
      const d = UNITS[e.type];
      this.corpses.push({
        type: e.type,
        x: e.x,
        z: e.z,
        k: ((Math.round(e.dir / D4) % 8) + 8) % 8,
        t: 0,
        c: teamS(w.players[e.owner].color),
      });
      many(3 + d.r * 7, d.domain === 'water' ? 'foam' : 'dust', d.r, 0.2);
      if (d.r > 0.9) {
        this.shake = Math.min(0.5, this.shake + 0.3);
      }
    } else if (e.t === 'boom') {
      if (e.kind === 'rock') {
        many(9, 'dust', e.r, 0.3);
      } else {
        many(10, 'smoke', e.r, 0.4, 1.2);
        many(6, 'blast', e.r, 0.3, 1.2);
        this.shake = Math.min(0.5, this.shake + 0.15);
      }
      many(8, 'chip', 0.3, 0.3);
    } else if (e.t === 'shot' && e.kind === 'cannon') {
      many(7, 'smoke', 0.3, 1.6);
      many(1, 'blast', 0.1, 1.5);
    } else if (e.t === 'clash') {
      many(e.big ? 5 : 2, e.b ? 'chip' : 'spark', 0.2, 0.6);
    } else if (e.t === 'work') {
      if (['tree', 'gold', 'stone', 'build'].includes(e.k)) {
        many(1, e.k === 'gold' ? 'spark' : 'chip', 0.3, 0.4);
      }
    } else if (e.t === 'ruin') {
      many(e.done ? 12 * e.w : 5, 'dust', e.w, 1, 1.6);
      if (e.done) {
        many(5 * e.w, 'smoke', e.w, 1, 1.4);
      }
      if (e.w > 1) {
        this.shake = Math.min(0.6, this.shake + 0.12 * e.w);
      }
      if (e.done && !BUILDINGS[e.type].walk) {
        this.ruins.push({
          type: e.type,
          st: FACTIONS[w.players[e.owner].faction].style,
          rot: e.w !== BUILDINGS[e.type].w ? 1 : 0,
          x: e.x,
          y: BUILDINGS[e.type].water ? 0 : w.height(e.x, e.z),
          z: e.z,
          w: e.w,
          t: 0,
        });
      }
    } else if (e.t === 'gone' && e.e.type === 'tree') {
      const r = e.e;
      if (!see(r.x, r.z)) {
        return;
      }
      const [k, n] = this.tree(r.v);
      this.fellers.push({ k, n, x: r.x, z: r.z, t: 0 });
    } else if (e.t === 'heal') {
      many(1, 'heal', 0.2, 0.8);
    } else if (e.t === 'chant') {
      many(3, 'amber', 0.6, 0.4);
    } else if (e.t === 'converted' || e.t === 'relic') {
      many(16, 'amber', 0.8, 0.4);
    } else if (e.t === 'raise') {
      many(12, 'ghost', 0.5, 0.2);
    } else if (e.t === 'built') {
      many(10, 'dust', 2, 0.3);
    }
  }

  // ------------------------------------------------------------ particles, dithered to match the sprites
  parts() {
    this.P = [];
    this.dots = [];
    this.lines = [];
    const cap = (this.pcap = 1000);
    const mk = (n, names, vs, fs, order) => {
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
          vertexShader: vs,
          fragmentShader: fs,
        }),
      );
      m.frustumCulled = false;
      m.renderOrder = order;
      this.scene.add(m);
      return [m, ...at];
    };
    const pt = [
      cap,
      ['ia', 'ib'],
      `attribute vec4 ia,ib;varying vec4 vc;varying vec2 vu;varying float vs;uniform float uZ;uniform vec2 uVP;void main(){vc=ib;vu=position.xy;vs=ia.x*3.+ia.z;vec4 p=projectionMatrix*viewMatrix*vec4(ia.xyz,1.);p.xy+=position.xy*ia.w*${PPU.toFixed(1)}*uZ*2./uVP;gl_Position=vec4(p.xy,0.,1.);}`,
      `varying vec4 vc;varying vec2 vu;varying float vs;${NOISE} void main(){vec2 q=floor(vu*9.+.5)/9.;float a=vc.a>1.5?step(length(vu),1.):smoothstep(1.,.2,length(q)+(n3(vec3(q*2.2,vs))-.5)*.8)*vc.a;a=floor(a*4.+.5)/4.;if(a<.1)discard;gl_FragColor=vec4(vc.rgb,min(1.,a));}`,
    ];
    this.pl = [4.5, 10].map((o) => mk(...pt, o)); // dust and foam lie under units, fire and smoke above
    [this.lm, this.la, this.lb, this.lc] = mk(
      500,
      ['ia', 'ib', 'ic'],
      'attribute vec4 ia,ib,ic;varying vec3 vc;uniform vec2 uVP;uniform float uZ;void main(){vc=ic.rgb;vec2 a=(projectionMatrix*viewMatrix*vec4(ia.xyz,1.)).xy*uVP*.5,b=(projectionMatrix*viewMatrix*vec4(ib.xyz,1.)).xy*uVP*.5,d=normalize(b-a+vec2(1e-4)),n=vec2(-d.y,d.x);vec2 p=mix(a,b,position.x*.5+.5)+n*position.y*max(.75,ia.w*.5*uZ);gl_Position=vec4(p*2./uVP,0.,1.);}',
      'varying vec3 vc;void main(){gl_FragColor=vec4(vc,1.);}',
      10,
    );
  }

  puff(x, y, z, k, s = 1) {
    if (this.P.length >= this.pcap - 60) {
      return;
    }
    const R = Math.random;
    const T = {
      dust: [0.7, 0.14, 0.42, this.biome === 'snow' ? '#e6edf2' : '#bfa274', 0.5, 0.25, 0.3, 0],
      smoke: [1.9, 0.2, 0.7, '#57504c', 0.7, 0.25, 0.9, 0],
      fire: [0.55, 0.2, 0.05, '#ff9a2e', 1, 0.15, 1.2, 0],
      blast: [0.35, 0.3, 0.8, '#ffd26a', 1, 0.4, 0.5, 0],
      foam: [0.9, 0.1, 0.26, '#e8f1ee', 0.6, 0.2, 0.05, 0],
      spark: [0.28, 0.04, 0.02, '#fff0a8', 1, 1.6, 1.4, -5],
      chip: [0.6, 0.045, 0.035, '#c69a63', 1, 1.5, 2.2, -7],
      heal: [1, 0.08, 0.03, '#fff0a0', 1, 0.2, 0.9, 0],
      amber: [1.1, 0.08, 0.03, '#ffc04a', 1, 0.25, 0.9, 0],
      ghost: [1.3, 0.1, 0.2, '#8dff6a', 0.7, 0.2, 0.8, 0],
      trail: [0.6, 0.06, 0.2, '#a39d97', 0.5, 0.1, 0.2, 0],
    }[k];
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
      c: teamS(T[3]),
      o: T[4],
      g: T[7],
    });
  }

  stepParts(dt) {
    const N = [0, 0];
    let L = 1;
    this.P = this.P.filter((p) => (p.t += dt) < p.T);
    const put = (x, y, z, s, c, o) => {
      if (N[L] >= this.pcap) {
        return;
      }
      const a = this.pl[L][1].array;
      const b = this.pl[L][2].array;
      const i = N[L]++ * 4;
      a[i] = x;
      a[i + 1] = y;
      a[i + 2] = z;
      a[i + 3] = s;
      b[i] = c[0];
      b[i + 1] = c[1];
      b[i + 2] = c[2];
      b[i + 3] = o;
    };
    for (const d of this.dots) {
      put(d[0], d[1], d[2], d[3], teamS(d[4]), 2);
    }
    this.dots.length = 0;
    for (const p of this.P) {
      L = p.low ? 0 : 1;
      p.vy += p.g * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const k = p.t / p.T;
      put(p.x, p.y, p.z, p.a + (p.b - p.a) * k, p.c, p.o * (1 - k * k));
    }
    this.pl.forEach(([m, a, b], i) => {
      m.geometry.instanceCount = N[i];
      m.visible = N[i] > 0;
      a.needsUpdate = b.needsUpdate = true;
    });
    let m = 0;
    for (const [x, y, z, u, v, w, c, k] of this.lines) {
      if (m >= 500) {
        break;
      }
      const i = m++ * 4;
      const C = teamS(c);
      this.la.array.set([x, y, z, k], i);
      this.lb.array.set([u, v, w, 0], i);
      this.lc.array.set([...C, 1], i);
    }
    this.lines.length = 0;
    this.lm.geometry.instanceCount = m;
    this.la.needsUpdate = this.lb.needsUpdate = this.lc.needsUpdate = true;
  }

  rings() {
    // selection ellipses, building outlines, flyer shadows
    const mk = (geo, op, order) => {
      const m = new THREE.InstancedMesh(
        geo,
        new THREE.MeshBasicMaterial({
          transparent: true,
          opacity: op,
          depthWrite: false,
          depthTest: false,
          toneMapped: false,
        }),
        700,
      );
      const M4 = new THREE.Matrix4();
      const C = new THREE.Color();
      m.frustumCulled = false;
      m.renderOrder = order;
      m.count = 0;
      m.setColorAt(0, C);
      this.scene.add(m);
      let n = 0;
      return {
        begin() {
          n = 0;
        },
        add(x, y, z, s, c, k) {
          if (n >= 700) {
            return;
          }
          M4.makeScale(s, 1, k || s);
          M4.setPosition(x, y, z);
          m.setMatrixAt(n, M4);
          m.setColorAt(n++, C.set(c));
        },
        end() {
          m.count = n;
          m.visible = n > 0;
          m.instanceMatrix.needsUpdate = true;
          m.instanceColor.needsUpdate = true;
        },
      };
    };
    const g = new THREE.RingGeometry(0.93, 1, 48);
    g.rotateX(-Math.PI / 2);
    this.ring = mk(g, 1, 3.5);
    const disc = new THREE.CircleGeometry(1, 20);
    disc.rotateX(-Math.PI / 2);
    this.blob = mk(disc, 0.34, 3.4);
    const f = (a, b) =>
      [
        [-a, -a],
        [a, -a],
        [a, a],
        [-a, a],
      ].map((p) => new THREE.Vector2(...p));
    const sh = new THREE.Shape(f(0.5));
    sh.holes.push(new THREE.Path(f(0.485).reverse()));
    const s = new THREE.ShapeGeometry(sh);
    s.rotateX(-Math.PI / 2);
    this.sq = mk(s, 1, 3.5);
  }
}
