// The model viewer: the full 3D models that the game's sprites are rendered from. ModelViewer.vue has its page.
import type { BuildingId, FactionId, UnitId } from '@tyrants/sim';
import type { ModelGeometry, NatureModel, UnitModel } from '@tyrants/models';
import {
  Batch,
  buildingGeo,
  col,
  depthMaterial,
  FISHER,
  modelAt,
  NATURES,
  natureGeo,
  plainName,
  U as UNI,
  UNIT_MODELS,
  unitGeo,
  unitMaterial,
  unitOf,
  upgradesOf,
  warm,
  WOMAN,
} from '@tyrants/models';
import { BUILDINGS, FACTIONS, UNITS } from '@tyrants/sim';
import * as THREE from 'three';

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
  UNIT_MODELS.filter((t) => t === id || t === id + WOMAN).map((t) => ({
    k: 'u',
    id: t,
    name: t === id ? name : `${name} (woman)`,
  }));
/** The unit as it is trained first, and after each upgrade of its line. */
const line = (id: UnitId): Entry[] => [
  ...both(id, UNITS[id].name),
  ...upgradesOf(id).flatMap((t, i) => both(modelAt(id, i + 1), t.name)),
];
const GROUPS: Record<string, Entry[]> = {
  Units: (Object.keys(UNITS) as UnitId[]).flatMap(line),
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

/** Puts the viewer into its place in the page. The answer takes it away again. */
export function openViewer(root: HTMLElement): () => void {
  warm();
  const $ = <T extends Element>(selector: string): T => {
    const e = root.querySelector<T>(selector);
    if (!e) {
      throw new Error(`The viewer has no ${selector}`);
    }
    return e;
  };
  const canvas = $<HTMLCanvasElement>('canvas');
  const list = $<HTMLElement>('.list');
  const faction = $<HTMLSelectElement>('[name=faction]');
  const pose = $<HTMLSelectElement>('[name=pose]');
  const spin = $<HTMLInputElement>('[name=spin]');
  const withMan = $<HTMLInputElement>('[name=man]');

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

  list.innerHTML = Object.entries(GROUPS)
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
  const manMaterial = unitMaterial({});
  /** Stands beside anything that is not a person. */
  const man = batchOf(unitGeo('villager'), manMaterial);

  function show(): void {
    shown.dispose();
    const g = geometryOf(entry);
    shown = batchOf(g);
    box = boxOf(g);
    const triangles = (g.index ? g.index.count : g.attributes.position.count) / 3;
    $('.name').innerHTML = `<b>${entry.name}</b>${triangles.toLocaleString()} triangles`;
    for (const b of list.querySelectorAll<HTMLElement>('button')) {
      b.setAttribute('aria-pressed', String(ENTRIES[Number(b.dataset.i)] === entry));
    }
  }

  // ---- the camera
  let yaw = 0.8;
  let pitch = 0.22;
  let zoom = 1;
  /** The fingers on the picture, or the mouse while its button is down. */
  const held = new Map<number, [x: number, y: number]>();
  /** How far two fingers are apart. */
  const span = (): number => {
    const [a, b] = [...held.values()];
    return b ? Math.hypot(a[0] - b[0], a[1] - b[1]) : 0;
  };
  const zoomBy = (k: number): void => {
    zoom = Math.max(0.35, Math.min(3, zoom * k));
  };

  list.onclick = (e) => {
    const i = e.target instanceof HTMLElement ? e.target.dataset.i : undefined;
    if (i) {
      entry = ENTRIES[Number(i)];
      zoom = 1;
      show();
    }
  };
  faction.onchange = show;
  canvas.onpointerdown = (e) => {
    held.set(e.pointerId, [e.clientX, e.clientY]);
    canvas.setPointerCapture(e.pointerId);
    spin.checked = false;
  };
  canvas.onpointermove = (e) => {
    const was = held.get(e.pointerId);
    if (!was) {
      return;
    }
    const apart = span();
    held.set(e.pointerId, [e.clientX, e.clientY]);
    if (apart) {
      zoomBy(apart / Math.max(1, span()));
      return;
    }
    yaw += (e.clientX - was[0]) * 0.01;
    pitch = Math.max(-0.05, Math.min(1.4, pitch + (e.clientY - was[1]) * 0.008));
  };
  canvas.onpointerup = canvas.onpointercancel = (e) => {
    held.delete(e.pointerId);
  };
  const onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    zoomBy(1 + Math.sign(e.deltaY) * 0.08);
  };
  canvas.addEventListener('wheel', onWheel, { passive: false });

  // ---- the loop
  let last = performance.now();
  let t = 0;
  let frame = 0;

  function fit(): boolean {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (w <= 0 || h <= 0) {
      return false;
    }
    const dpr = Math.min(devicePixelRatio || 1, 2);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      renderer.setPixelRatio(dpr);
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }
    return true;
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
    frame = requestAnimationFrame(loop);
    const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
    last = now;
    if (!fit()) {
      return;
    }
    t += dt;
    UNI.uTime.value = t;
    if (spin.checked) {
      yaw += dt * 0.4;
    }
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
  frame = requestAnimationFrame(loop);

  return () => {
    cancelAnimationFrame(frame);
    canvas.removeEventListener('wheel', onWheel);
    for (const x of [shown, man, disc.geometry, disc.material, material, manMaterial, depth]) {
      x.dispose();
    }
    renderer.dispose();
    // browsers allow only a few pictures in 3D at once
    renderer.forceContextLoss();
  };
}
