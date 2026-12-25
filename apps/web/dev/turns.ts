// The sprite frames of one unit in all 8 directions: turns.html#type,size,first,count. A row for each direction. Every
// frame stands on its own anchor, so what moves here also moves in the game.
import type { UnitModel } from '@tyrants/models';
import * as THREE from 'three';
import { bakeUnit, DIRS, F, PER } from '../src/view/sprites/frames.ts';
import { openStudio } from '../src/view/sprites/studio.ts';
import { canvas, framed, ready, words } from './stage.ts';

const [type = 'fisher', size = '2', first = String(F.idle), count = String(F.die)] =
  words('fisher');
const s = Number(size);
const n = Number(count);
const W = innerWidth;
const H = innerHeight;
const r = new THREE.WebGLRenderer({ canvas });
r.setSize(W, H);
openStudio(r);
r.setClearColor('#7f9148');
r.clear();

const cam = new THREE.OrthographicCamera(0, W, H, 0, -1, 1);
const sc = new THREE.Scene();
const b = bakeUnit(type as UnitModel);
for (let d = 0; d < DIRS; d++) {
  for (let i = 0; i < n; i++) {
    const k = d * PER + Number(first) + i;
    const m = framed(b, k, s);
    const at = k * 4;
    const foot = (b.n + k) * 4;
    m.position.set(
      Math.round(((i + 0.5) * W) / n) + (b.places[at + 2] / 2 - b.places[foot]) * s,
      Math.round(H - ((d + 0.72) * H) / DIRS) + (b.places[at + 3] / 2 - b.places[foot + 1]) * s,
      0,
    );
    sc.add(m);
  }
}
r.render(sc, cam);
document.body.dataset.sheet = `${b.W}x${b.H}`;
ready(1);
