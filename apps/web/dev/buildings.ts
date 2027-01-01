// A building as the battlefield shows it, for every faction: buildings.html#type,columns,scale,faction,faction...
// A faction@1 is turned, and faction@0@2 shows the second stage of building it.
import type { BuildingId, FactionId } from '@tyrants/sim';
import { FACTIONS } from '@tyrants/sim';
import * as THREE from 'three';
import { bakeBuilding } from '../src/view/sprites/frames.ts';
import { openStudio } from '../src/view/sprites/studio.ts';
import { canvas, framed, ready, words } from './stage.ts';

const [type = 'wonder', columns = '4', scale = '2', ...rest] = words('wonder');
const list = rest.length ? rest : Object.keys(FACTIONS);
const W = innerWidth;
const H = innerHeight;
const r = new THREE.WebGLRenderer({ canvas });
r.setSize(W, H);
openStudio(r);
r.setClearColor('#7f9148');
r.clear();

const cam = new THREE.OrthographicCamera(0, W, H, 0, -1, 1);
const sc = new THREE.Scene();
const C = Number(columns);
const cw = W / C;
const ch = H / Math.ceil(list.length / C);
list.forEach((word, i) => {
  const [style, rot, frame = '0'] = word.split('@');
  const b = bakeBuilding(
    type as BuildingId,
    style as FactionId,
    rot === '1' ? 1 : 0,
    Number(scale),
  );
  const k = Number(frame);
  const [, , w, h] = b.places.slice(k * 4, k * 4 + 4);
  const m = framed(b, k, Math.min(cw / w, ch / h, 3));
  m.position.set(((i % C) + 0.5) * cw, H - (((i / C) | 0) + 0.5) * ch, 0);
  sc.add(m);
});
r.render(sc, cam);
ready(list.length);
