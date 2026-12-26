// What the pages in this folder share. They draw something from their address (#...) for a person or a script to look at,
// and set data-n on the body when it is there.
import type { ModelGeometry } from '@tyrants/models';
import * as THREE from 'three';
import type { Sheet } from '../src/view/sprites/bake.ts';

export const canvas = document.querySelector('#c') as HTMLCanvasElement;
/** What follows the # in the address, split at the commas. */
export const words = (otherwise: string): string[] =>
  (location.hash.slice(1) || otherwise).split(',');
export const ready = (n: number): void => {
  document.body.dataset.n = String(n);
};

export function openStage(): THREE.WebGLRenderer {
  const r = new THREE.WebGLRenderer({ canvas, antialias: true });
  r.setSize(innerWidth, innerHeight);
  r.toneMapping = THREE.ACESFilmicToneMapping;
  r.toneMappingExposure = 1.2;
  r.shadowMap.enabled = true;
  return r;
}

/** A scene with the light of the model viewer of the docs. `half` is how far the shadows reach. */
export function lit(
  at: [x: number, y: number, z: number],
  half: number,
  detail: number,
  far?: number,
): THREE.Scene {
  const sc = new THREE.Scene();
  sc.background = new THREE.Color('#8d8674');
  const s = new THREE.DirectionalLight('#ffeccc', 3.4);
  s.position.set(...at);
  s.castShadow = true;
  s.shadow.mapSize.set(detail, detail);
  s.shadow.normalBias = 0.02;
  Object.assign(s.shadow.camera, { left: -half, right: half, top: half, bottom: -half });
  if (far) {
    s.shadow.camera.far = far;
  }
  sc.add(s, new THREE.HemisphereLight('#c4dcf2', '#7a6440', 1.6));
  return sc;
}

export function boxOf(g: ModelGeometry): THREE.Box3 {
  if (!g.boundingBox) {
    g.computeBoundingBox();
  }
  return g.boundingBox as THREE.Box3;
}

export const RED = '#c62f1f';

const vertexShader =
  'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}';
const fragmentShader =
  'uniform sampler2D t;uniform vec4 q;varying vec2 u;void main(){vec4 c=texture2D(t,q.xy+u*q.zw);if(c.a<.1)discard;float m=clamp((1.-c.a)*2.,0.,1.);if(c.a<.4){gl_FragColor=vec4(0.,0.,0.,.35);return;}vec3 k=mix(c.rgb,vec3(.13,.36,.85)*(dot(c.rgb,vec3(.33))*1.6),m);gl_FragColor=vec4(k,1.);}';
/** One picture of a sheet, enlarged, in blue. */
export function framed(b: Sheet, k: number, s: number): THREE.Mesh {
  const [x, y, w, h] = b.places.slice(k * 4, k * 4 + 4);
  return new THREE.Mesh(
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
}
