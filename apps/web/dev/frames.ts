// The baked sprite frames of some units, enlarged: frames.html#type,type,... Each row: idle, 4 walk, 3 attack, dead.
import type { UnitModel } from '@tyrants/models';
import * as THREE from 'three';
import { bakeUnit, F, PER } from '../src/view/sprites/frames.ts';
import { openStudio } from '../src/view/sprites/studio.ts';
import { canvas, framed, ready, words } from './stage.ts';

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
const cam = new THREE.OrthographicCamera(0, W, H, 0, -1, 1);
const sc = new THREE.Scene();
const rh = H / types.length;
const cw = W / FRAMES.length;
types.forEach((t, j) => {
  const b = bakeUnit(t);
  const table = b.places;
  FRAMES.forEach((f, i) => {
    const k = PER * (i % 3 === 1 ? 1 : 2) + f;
    const w = table[k * 4 + 2];
    const h = table[k * 4 + 3];
    const m = framed(b, k, Math.min(cw / w, rh / h, 2.5));
    m.position.set((i + 0.5) * cw, H - (j + 0.5) * rh, 0);
    sc.add(m);
  });
});
r.render(sc, cam);
ready(1);
