// Side view or three-quarter contact sheet of models: creatures.html#yaw,cols,type,type... or
// #yaw,cols,head,type,type... to frame the heads. type@3.14 shows it walking, that far into its stride.
import type { ModelGeometry, UnitModel } from '@tyrants/models';
import { Batch, col, depthMaterial, U as UNI, unitGeo, unitMaterial } from '@tyrants/models';
import * as THREE from 'three';
import { boxOf, lit, openStage, ready, RED, words } from './stage.ts';

const [yaw = '1.05', cols = '4', ...rest] = words('1.05');
const heads = rest[0] === 'head';
const asked = heads ? rest.slice(1) : rest;
const types = asked.length
  ? asked
  : [
      'proto',
      'dryo',
      'pachy',
      'wildRaptor',
      'flanker',
      'duneRunner',
      'royalGuard',
      'tyrantRider',
      'riverReaper',
      'frostclaw',
      'jadeCrest',
      'shadeAgent',
      'breacher',
      'spinethrower',
      'powderback',
      'siegeWarden',
    ];

const side = Math.sin(Number(yaw)) * 20;
const front = Math.cos(Number(yaw)) * 20;
const C = Number(cols);
const R = Math.ceil(types.length / C);
const w = innerWidth / C;
const h = innerHeight / R;
const r = openStage();
r.setScissorTest(true);
const mat = unitMaterial({});
const dep = depthMaterial();
UNI.uTime.value = 1;

/** Frames the jaws, or the head if the mouth never opens. */
function lookAtHead(cam: THREE.OrthographicCamera, g: ModelGeometry): void {
  const P = g.attributes.position.array;
  const X = g.attributes.aA.array;
  const V = g.attributes.aX.array;
  let jaw = false;
  let top = 0;
  for (let i = 0; i < V.length; i += 4) {
    jaw ||= X[i + 3] === 11 && V[i] > 0.9 && V[i] < 1.1;
    if (X[i + 3] === 10) {
      top = Math.max(top, V[i]);
    }
  }
  const box = new THREE.Box2();
  for (let i = 0; i < X.length / 4; i++) {
    const part = X[i * 4 + 3];
    if (jaw ? part === 11 : part === 10 && V[i * 4] > top * 0.985) {
      box.expandByPoint(new THREE.Vector2(P[i * 3 + 2], P[i * 3 + 1]));
    }
  }
  const l = (box.max.x - box.min.x) * 0.95;
  const y = jaw ? box.max.y + l * 0.1 : (box.min.y + box.max.y) / 2;
  const z = (box.min.x + box.max.x) / 2;
  Object.assign(cam, { left: (-l * w) / h, right: (l * w) / h, top: l, bottom: -l });
  cam.updateProjectionMatrix();
  cam.position.set(side, y + 4, z + front);
  cam.lookAt(0, y, z);
}

types.forEach((name, i) => {
  const [t, stride] = name.split('@');
  const sc = lit([4, 9, 6], 4, 1024);
  const g = unitGeo(t as UnitModel);
  const b = new Batch(g, mat, dep, sc, 1, true);
  const B = boxOf(g);
  b.begin();
  b.add(0, 0, 0, 0, 1, stride ? Number(stride) : 0.9, stride ? 1 : 0.5, 0, 0, col(RED), 1e3, 1.5);
  b.end();
  const L = Math.max(B.max.z - B.min.z, B.max.x - B.min.x) * 0.54;
  const low = Math.min(0, B.min.y);
  const hh = Math.max((L * h) / w, (B.max.y - low) * 0.56);
  const cam = new THREE.OrthographicCamera((-hh * w) / h, (hh * w) / h, hh, -hh, 0.1, 60);
  const cy = (B.max.y + low) / 2;
  const cz = (B.max.z + B.min.z) / 2;
  cam.position.set(side, cy + 6, cz + front);
  cam.lookAt(0, cy, cz);
  if (heads) {
    lookAtHead(cam, g);
  }
  const x = (i % C) * w;
  const y = innerHeight - (((i / C) | 0) + 1) * h;
  r.setViewport(x, y, w, h);
  r.setScissor(x, y, w - 2, h - 2);
  r.render(sc, cam);
});
ready(types.length);
