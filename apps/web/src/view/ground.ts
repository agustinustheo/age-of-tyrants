// The painted ground and the water over it.
import { col, mix, NOISE, U as UNI } from '@tyrants/models';
import type { Biome, World } from '@tyrants/sim';
import { noise2, TER, WATER_Y } from '@tyrants/sim';
import * as THREE from 'three';
import { BIOME } from './biomes.ts';
import { SUN, TOS } from './projection.ts';

/** Tiles along one side of a piece of the ground. Pieces outside the picture are not drawn. */
const PIECE = 24;

export function paintGround(w: World, biome: Biome): THREE.Group {
  const B = BIOME[biome];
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
      const du = (Fz(x * 0.8 + 9, z * 0.8, 2) - 0.5) * 1.5;
      const dv = (Fz(x * 0.8, z * 0.8 + 9, 2) - 0.5) * 1.5;
      const m = Fz(x * 0.16, z * 0.16, 3);
      for (const [a, b] of [
        [-0.4, -0.4],
        [0.4, -0.4],
        [-0.4, 0.4],
        [0.4, 0.4],
        [0, 0],
      ]) {
        const u = x + a + du;
        const v = z + b + dv;
        const q = Math.max(0, Math.min(N - 1, u | 0));
        const p = Math.max(0, Math.min(N - 1, v | 0));
        const t = ter[p * N + q];
        const P = pal[t];
        for (let d = 0; d < 3; d++) {
          o[d] += t === 0 ? P[d] + (g2[d] - P[d]) * Math.min(1, Math.max(0, (m - 0.35) * 3)) : P[d];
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
      uKind: { value: biome === 'desert' ? 1 : biome === 'snow' ? 2 : 0 },
    },
    vertexShader:
      'attribute vec3 color;varying vec3 vW,vN,vC;void main(){vW=position;vN=normal;vC=color;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec3 vW,vN,vC; uniform vec3 uS; uniform int uKind; ${NOISE} ${TOS}
    float h2(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
    void main(){ if(vW.y<-.2&&max(vW.x,vW.z)-1.2247*(vW.y+.2)>uN) discard; vec2 q=vW.xz, g=floor(q*28.)/28.; vec3 c=vC; float a=n3(vec3(q*.9,1.)), b=n3(vec3(g*6.,4.)), s=n3(vec3(g.x*22.-g.y*3.,g.y*9.+g.x*3.,7.)), p=h2(floor(q*28.));
      if(uKind==0) c*=.52+.22*a+.30*b+.34*s+.16*(p-.5)+.16*step(.93,p); else if(uKind==1){ float r=sin((q.x*.8+q.y*2.2+n3(vec3(q*.5,2.))*5.)*4.); c*=.80+.14*a+.12*b+.08*s+.055*r+.08*(p-.5); } else { c*=.84+.12*b+.08*s+.05*(p-.5); c=mix(c,c*vec3(.8,.9,1.05),(1.-a)*.7); }
      c*=mix(1.,.6,smoothstep(.02,-.24,vW.y)); float l=max(0.,dot(normalize(vN),uS))/uS.y; c*=.32+.68*pow(l,1.7); c=toS(c*1.05); c=floor(c*36.+.5)/36.; gl_FragColor=vec4(fow(c,q),1.); }`,
  });
  const all = new THREE.Group();
  const P = PIECE * S;
  for (let j = 0; j < V - 1; j += P) {
    for (let i = 0; i < V - 1; i += P) {
      const piece = new THREE.BufferGeometry();
      piece.setAttribute('position', g.getAttribute('position'));
      piece.setAttribute('normal', g.getAttribute('normal'));
      piece.setAttribute('color', g.getAttribute('color'));
      const own: number[] = [];
      for (let v = j; v < Math.min(V - 1, j + P); v++) {
        const row = v * (V - 1) * 6;
        for (let k = row + i * 6; k < row + Math.min(V - 1, i + P) * 6; k++) {
          own.push(idx[k]);
        }
      }
      piece.setIndex(new THREE.BufferAttribute(new Uint32Array(own), 1));
      const r = PIECE / 2;
      // the ground is never more than a few tiles high or deep
      piece.boundingSphere = new THREE.Sphere(
        new THREE.Vector3(i / S + r, 0, j / S + r),
        Math.hypot(r, r) + 6,
      );
      const mesh = new THREE.Mesh(piece, m);
      mesh.renderOrder = 0;
      all.add(mesh);
    }
  }
  return all;
}

/** The water, or null on a dry map. */
export function paintWater(w: World, biome: Biome): THREE.Mesh | null {
  const B = BIOME[biome];
  if (!w.map.ter.some((t) => t === TER.WATER || t === TER.SHALLOW)) {
    return null;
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
      uIce: { value: biome === 'snow' ? 1 : 0 },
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
  return mesh;
}
