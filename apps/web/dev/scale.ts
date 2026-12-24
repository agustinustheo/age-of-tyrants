// Everything side by side at its true size in the game: scale.html#yaw,type,type,... type@3.14 walks, that far into its
// stride. A "/" starts a new row.
import type { BuildingModel, UnitModel } from '@tyrants/models';
import {
  Batch,
  buildingGeo,
  col,
  depthMaterial,
  U as UNI,
  unitGeo,
  unitMaterial,
} from '@tyrants/models';
import { BUILDINGS } from '@tyrants/sim';
import * as THREE from 'three';
import { boxOf, lit, openStage, ready, RED, words } from './stage.ts';

const [turn = '1.2', ...list] = words(
  '1.2,villager,flanker,royalGuard,villager,tyrantRider,villager,siegeWarden',
);
const yaw = Number(turn);
const r = openStage();
const sc = lit([8, 18, 12], 26, 4096, 80);
const dep = depthMaterial();
const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(200, 200).rotateX(-Math.PI / 2),
  new THREE.MeshStandardMaterial({ color: '#7d755f', roughness: 1 }),
);
floor.receiveShadow = true;
sc.add(floor);
UNI.uTime.value = 1;

const rows: string[][] = [[]];
for (const t of list) {
  if (t === '/') {
    rows.push([]);
  } else {
    rows[rows.length - 1].push(t);
  }
}

/** Puts the models of one row side by side. */
function line(row: string[]) {
  let width = 0;
  let height = 0;
  let depth = 0;
  const models = row.map((word) => {
    const [t, stride] = word.split('@');
    const g = t in BUILDINGS ? buildingGeo(t as BuildingModel, 'iron') : unitGeo(t as UnitModel);
    const B = boxOf(g);
    const a = Math.abs(Math.sin(yaw));
    const b = Math.abs(Math.cos(yaw));
    const half = ((B.max.z - B.min.z) * a + (B.max.x - B.min.x) * b) / 2;
    const middle = (B.max.z + B.min.z) / 2;
    const x = width + half - middle * Math.sin(yaw);
    width += half * 2 + 0.3;
    height = Math.max(height, B.max.y);
    depth = Math.max(depth, (B.max.z - B.min.z) * b + (B.max.x - B.min.x) * a);
    return { g, x, stride, lift: Math.max(0, -B.min.y) };
  });
  return { models, width, height, depth };
}

const lines = rows.map(line);
const wide = Math.max(...lines.map((l) => l.width));
const tall = lines.reduce((s, l) => s + l.height, 0);
let back = 0;
for (const { models, width, depth } of lines) {
  for (const { g, x, stride, lift } of models) {
    const b = new Batch(g, unitMaterial({}), dep, sc, 1, true);
    const phase = stride ? Number(stride) : 0.9;
    b.begin();
    b.add(x - width / 2, lift, back, yaw, 1, phase, stride ? 1 : 0, 0, 0, col(RED), 1e3, 1.5);
    b.end();
  }
  back -= depth + 1.5;
}

const hw = Math.max(wide * 0.52, ((tall * 0.5 + 1) * innerWidth) / innerHeight);
const hh = (hw * innerHeight) / innerWidth;
const cz = lines.length > 1 ? back / 2 : 0;
const cy = lines[0].height / 2;
const cam = new THREE.OrthographicCamera(-hw, hw, hh, -hh, 0.1, 200);
cam.position.set(0, cy + 16, cz + 40);
cam.lookAt(0, cy, cz);
r.render(sc, cam);
ready(1);
