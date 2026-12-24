// The baked sprite frames of some units, enlarged: frames.html#type,type,... Each row: idle, 4 walk, 3 attack, dead.
import type { UnitModel } from '@tyrants/models';
import * as THREE from 'three';
import { bakeUnit, F, PER } from '../src/view/sprites/frames.ts';
import { openStudio } from '../src/view/sprites/studio.ts';
import { canvas, ready, words } from './stage.ts';

const types = words('flanker,tyrantRider,breacher') as UnitModel[];
const W = innerWidth;
const H = innerHeight;
const r = new THREE.WebGLRenderer({ canvas });
r.setSize(W, H);
openStudio(r);
r.setClearColor('#7f9148');
r.clear();

const FRAMES = [
  0,
  F.walk,
  F.walk + 2,
  F.walk + 4,
  F.walk + 6,
  F.atk + 1,
  F.atk + 2,
  F.atk + 4,
  F.die + 2,
];
const vertexShader =
  'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}';
const fragmentShader =
  'uniform sampler2D t;uniform vec4 q;varying vec2 u;void main(){vec4 c=texture2D(t,q.xy+u*q.zw);if(c.a<.1)discard;float m=clamp((1.-c.a)*2.,0.,1.);if(c.a<.4){gl_FragColor=vec4(0.,0.,0.,.35);return;}vec3 k=mix(c.rgb,vec3(.13,.36,.85)*(dot(c.rgb,vec3(.33))*1.6),m);gl_FragColor=vec4(k,1.);}';

const cam = new THREE.OrthographicCamera(0, W, H, 0, -1, 1);
const sc = new THREE.Scene();
const rh = H / types.length;
const cw = W / FRAMES.length;
types.forEach((t, j) => {
  const b = bakeUnit(t);
  const table = b.tab.image.data as Float32Array;
  FRAMES.forEach((f, i) => {
    const k = PER * (i % 3 === 1 ? 1 : 2) + f;
    const [x, y, w, h] = table.slice(k * 4, k * 4 + 4);
    const s = Math.min(cw / w, rh / h, 2.5);
    const m = new THREE.Mesh(
      new THREE.PlaneGeometry(w * s, h * s),
      new THREE.ShaderMaterial({
        transparent: true,
        uniforms: {
          t: { value: b.tex },
          q: { value: new THREE.Vector4(x / b.W, y / b.H, w / b.W, h / b.H) },
        },
        vertexShader,
        fragmentShader,
      }),
    );
    m.position.set((i + 0.5) * cw, H - (j + 0.5) * rh, 0);
    sc.add(m);
  });
});
r.render(sc, cam);
ready(1);
