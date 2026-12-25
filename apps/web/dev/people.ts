// Men and women side by side as the game draws them: people.html#scale,colour,frames,look,look,... A look is a model, or
// a model:tools. Each has a row for the man and one for the woman, with all 8 directions. `frames` is walk, idle, work,
// fall, or the numbers of frames with a "+" between them; each picks one or more pictures for every direction.
import type { UnitModel } from '@tyrants/models';
import { UNIT_MODELS } from '@tyrants/models';
import * as THREE from 'three';
import { rgbOf } from '../src/view/projection.ts';
import type { Sheet } from '../src/view/sprites/bake.ts';
import { bakeUnit, DIRS, F, PER } from '../src/view/sprites/frames.ts';
import { openStudio } from '../src/view/sprites/studio.ts';
import { canvas, ready, words } from './stage.ts';

const [size = '1', color = 'c62f1f', which = 'idle', ...looks] = words(
  '1,c62f1f,idle,villager,archer',
);
const s = Number(size);
const FRAMES: Record<string, number[]> = {
  idle: [F.idle],
  walk: [F.walk, F.walk + 2, F.walk + 4, F.walk + 6],
  work: [F.atk, F.atk + 1, F.atk + 2, F.atk + 3],
  fall: [F.die, F.die + 1, F.die + 2],
};
const frames = FRAMES[which] ?? which.split('+').map(Number);
const r = new THREE.WebGLRenderer({ canvas });
r.setSize(innerWidth, innerHeight);
openStudio(r);
r.setClearColor('#7f9148');
r.clear();

const vertexShader =
  'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}';
/** The colours of the game's own sprites. */
const fragmentShader =
  'uniform sampler2D t;uniform vec4 q;uniform vec3 p;varying vec2 u;void main(){vec4 c=texture2D(t,q.xy+u*q.zw);if(c.a<.1)discard;if(c.a<.45){gl_FragColor=vec4(.02,.03,.06,.42);return;}float k=clamp((1.-c.a)*2.,0.,1.),l=dot(c.rgb,vec3(.33));gl_FragColor=vec4(mix(c.rgb,p*(.18+l*1.02)+max(0.,l-.72)*.6,smoothstep(.15,.6,k)),1.);}';

const sc = new THREE.Scene();
const rows = looks.flatMap((look): [UnitModel, number][] => {
  const [type, vr = '0'] = look.split(':');
  return UNIT_MODELS.filter((t) => t === type || t === `${type}Woman`).map((t) => [t, Number(vr)]);
});
/** Puts a frame with its feet at x, y. */
function put(b: Sheet, k: number, x: number, y: number): void {
  const [bx, by, w, h] = b.places.slice(k * 4, k * 4 + 4);
  const [ax, ay] = b.places.slice((b.n + k) * 4);
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w * s, h * s),
    new THREE.ShaderMaterial({
      transparent: true,
      depthTest: false,
      uniforms: {
        t: { value: b.tex },
        p: { value: new THREE.Vector3(...rgbOf(`#${color}`)) },
        q: { value: new THREE.Vector4(bx / b.W, by / b.H, w / b.W, h / b.H) },
      },
      vertexShader,
      fragmentShader,
    }),
  );
  m.position.set(Math.round(x) + (w / 2 - ax) * s, Math.round(y) + (h / 2 - ay) * s, 0);
  sc.add(m);
}
const wide = innerWidth / (DIRS * frames.length);
const high = innerHeight / rows.length;
const weights = rows.map(([type, vr], i) => {
  const b = bakeUnit(type, vr);
  for (let d = 0; d < DIRS; d++) {
    frames.forEach((f, j) =>
      put(b, d * PER + f, (d * frames.length + j + 0.5) * wide, innerHeight - (i + 0.74) * high),
    );
  }
  return `${type}:${vr} ${b.W}x${b.H}`;
});
r.render(sc, new THREE.OrthographicCamera(0, innerWidth, innerHeight, 0, -1, 1));
document.body.dataset.sheets = weights.join(' ');
ready(1);
