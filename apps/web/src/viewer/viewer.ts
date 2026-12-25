// The model viewer (models.html): the full 3D models that the game's sprites are rendered from.
import type { BuildingId, FactionId, UnitId } from '@tyrants/sim';
import type { ModelGeometry, NatureModel, UnitModel } from '@tyrants/models';
import {
  Batch,
  buildingGeo,
  col,
  depthMaterial,
  FISHER,
  NATURES,
  natureGeo,
  U as UNI,
  UNIT_MODELS,
  unitGeo,
  unitMaterial,
  warm,
} from '@tyrants/models';
import { BUILDINGS, FACTIONS, UNITS } from '@tyrants/sim';
import * as THREE from 'three';
import { $ } from '../page/dom.ts';
import { unitOf } from '../view/unit.ts';
import { plainName } from '../view/women.ts';

/** A model in the list: a unit, a building or something from nature. */
type Entry =
  | { k: 'u'; id: UnitModel; name: string }
  | { k: 'b'; id: BuildingId; name: string }
  | { k: 'n'; id: NatureModel; name: string };

const LOADS: [UnitModel, string][] = [
  ['haulBerries', 'berries'],
  ['haulGrain', 'grain'],
  ['haulMeat', 'meat'],
  ['haulWood', 'wood'],
  ['haulGold', 'gold'],
  ['haulStone', 'stone'],
  ['haulFish', 'fish'],
];
/** An entry for the model, and one for the woman if it has one. */
const both = (id: UnitModel, name: string): Entry[] =>
  UNIT_MODELS.filter((t) => plainName(t) === id).map((t) => ({
    k: 'u',
    id: t,
    name: t === id ? name : `${name} (woman)`,
  }));
const GROUPS: Record<string, Entry[]> = {
  Units: (Object.keys(UNITS) as UnitId[]).flatMap((id) => both(id, UNITS[id].name)),
  'Villagers at work': [
    ...both('fisher', 'Villager who fishes'),
    ...LOADS.flatMap(([id, what]) => both(id, `Villager with ${what}`)),
  ],
  Buildings: (Object.keys(BUILDINGS) as BuildingId[]).map((id) => ({
    k: 'b',
    id,
    name: BUILDINGS[id].name,
  })),
  Nature: NATURES.map((id) => ({ k: 'n', id, name: id[0].toUpperCase() + id.slice(1) })),
};
const ENTRIES = Object.values(GROUPS).flat();

warm();
const canvas = $<HTMLCanvasElement>('canvas');
const faction = $<HTMLSelectElement>('#fac');
const pose = $<HTMLSelectElement>('#pose');
const spin = $<HTMLInputElement>('#spin');
const withMan = $<HTMLInputElement>('#man');

// ---- the stage
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setClearColor('#4b4740');
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.2;
renderer.shadowMap.enabled = true;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 200);
const sun = new THREE.DirectionalLight('#ffeccc', 3.4);
sun.position.set(9, 15, 10.5);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, far: 50 });
sun.shadow.bias = -0.0006;
sun.shadow.normalBias = 0.03;
scene.add(sun, new THREE.HemisphereLight('#c4dcf2', '#7a6440', 1.6));
const disc = new THREE.Mesh(
  new THREE.CircleGeometry(60, 64).rotateX(-Math.PI / 2),
  new THREE.MeshStandardMaterial({ color: '#6b6457', roughness: 1 }),
);
disc.receiveShadow = true;
scene.add(disc);
const material = unitMaterial({});
const depth = depthMaterial();
const batchOf = (g: ModelGeometry, m = material) => new Batch(g, m, depth, scene, 1, true);
const boxOf = (g: ModelGeometry): THREE.Box3 => {
  if (!g.boundingBox) {
    g.computeBoundingBox();
  }
  return g.boundingBox as THREE.Box3;
};

// ---- the model
const geometryOf = (e: Entry): ModelGeometry =>
  e.k === 'u'
    ? unitGeo(e.id)
    : e.k === 'b'
      ? buildingGeo(e.id, FACTIONS[faction.value as FactionId].style)
      : natureGeo(e.id, 0);

$('#list').innerHTML = Object.entries(GROUPS)
  .map(
    ([title, entries]) =>
      `<h2>${title}</h2>${entries
        .map((e) => `<button type="button" data-i="${ENTRIES.indexOf(e)}">${e.name}</button>`)
        .join('')}`,
  )
  .join('');
faction.innerHTML = Object.values(FACTIONS)
  .map((f) => `<option value="${f.id}">${f.name}</option>`)
  .join('');

let entry = ENTRIES.find((e) => e.id === 'tyrantRider') ?? ENTRIES[0];
let shown = batchOf(geometryOf(entry));
let box = boxOf(geometryOf(entry));
/** Stands beside anything that is not a person. */
const man = batchOf(unitGeo('villager'), unitMaterial({}));

function show(): void {
  scene.remove(shown.mesh);
  shown.mesh.dispose();
  const g = geometryOf(entry);
  shown = batchOf(g);
  box = boxOf(g);
  const triangles = (g.index ? g.index.count : g.attributes.position.count) / 3;
  $('#name').innerHTML = `<b>${entry.name}</b>${triangles.toLocaleString()} triangles`;
  for (const b of document.querySelectorAll<HTMLElement>('nav button')) {
    b.setAttribute('aria-pressed', String(ENTRIES[Number(b.dataset.i)] === entry));
  }
}

// ---- the camera
let yaw = 0.8;
let pitch = 0.22;
let zoom = 1;
let drag: [x: number, y: number] | null = null;

$('#list').onclick = (e) => {
  const i = e.target instanceof HTMLElement ? e.target.dataset.i : undefined;
  if (i) {
    entry = ENTRIES[Number(i)];
    zoom = 1;
    show();
  }
};
faction.onchange = show;
canvas.onpointerdown = (e) => {
  drag = [e.clientX, e.clientY];
  canvas.setPointerCapture(e.pointerId);
  spin.checked = false;
};
canvas.onpointermove = (e) => {
  if (drag) {
    yaw += (e.clientX - drag[0]) * 0.01;
    pitch = Math.max(-0.05, Math.min(1.4, pitch + (e.clientY - drag[1]) * 0.008));
    drag = [e.clientX, e.clientY];
  }
};
canvas.onpointerup = () => {
  drag = null;
};
canvas.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    zoom = Math.max(0.35, Math.min(3, zoom * (1 + Math.sign(e.deltaY) * 0.08)));
  },
  { passive: false },
);

// ---- the loop
let last = performance.now();
let t = 0;

function fit(): void {
  const { clientWidth: w, clientHeight: h } = canvas;
  if (
    canvas.width !== Math.round(w * devicePixelRatio) ||
    canvas.height !== Math.round(h * devicePixelRatio)
  ) {
    renderer.setPixelRatio(devicePixelRatio);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
}

function aim(side: number, lift: number): void {
  const H = box.max.y - box.min.y;
  const W = Math.max(box.max.x - box.min.x + side * 2, box.max.z - box.min.z);
  const R = Math.max(H * 0.62, W * 0.52) * zoom * Math.max(1, 1.1 / camera.aspect);
  const d = (R / Math.tan((15 * Math.PI) / 180)) * 1.15;
  const y = box.max.y / 2 + lift;
  camera.position.set(
    Math.sin(yaw) * Math.cos(pitch) * d,
    y + Math.sin(pitch) * d,
    Math.cos(yaw) * Math.cos(pitch) * d,
  );
  camera.lookAt(0, y, 0);
}

function loop(now: number): void {
  requestAnimationFrame(loop);
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  t += dt;
  UNI.uTime.value = t;
  if (spin.checked) {
    yaw += dt * 0.4;
  }
  fit();
  const unit = entry.k === 'u';
  const air = entry.k === 'u' && unitOf(entry.id)?.domain === 'air';
  const lift = air ? 0.9 : 0;
  const color = col(FACTIONS[faction.value as FactionId].color);
  const moves = unit && (pose.value === 'walk' || air) ? 1 : 0;
  const strikes = unit && pose.value === 'atk' ? (t * 1.2) % 1 : 0;
  const variant =
    plainName(entry.id) !== 'fisher'
      ? 0
      : moves
        ? FISHER.walk
        : strikes
          ? FISHER.thrust[(strikes * 6) | 0]
          : FISHER.ready;
  const y = lift - Math.min(0, unit && !air ? box.min.y : 0);
  shown.begin();
  shown.add(0, y, 0, 0, 1, t * (air ? 5 : 6), moves, strikes, variant, color, 1e3, 1.5);
  shown.end();
  const side = withMan.checked && box.max.z - box.min.z > 1.2 ? 0.5 : 0;
  man.begin();
  if (side) {
    man.add(box.max.x + side, 0, 0, 0, 1, 0.9, 0, 0, 0, color, 1e3, 1.5);
  }
  man.end();
  aim(side, lift);
  renderer.render(scene, camera);
}

show();
requestAnimationFrame(loop);
