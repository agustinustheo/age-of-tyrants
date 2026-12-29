// Pictures of units and buildings for buttons and panels. Each is drawn once and kept.
import type { ModelGeometry, NatureModel, UnitModel } from '@tyrants/models';
import {
  Batch,
  buildingGeo,
  col,
  depthMaterial,
  natureGeo,
  U as UNI,
  unitGeo,
  unitMaterial,
  unitOf,
} from '@tyrants/models';
import type { BuildingId, FactionId } from '@tyrants/sim';
import { FACTIONS } from '@tyrants/sim';
import * as THREE from 'three';

/** How a model stands and how the camera frames it. */
interface Pose {
  yaw: number;
  phase: number;
  move: number;
  variant: number;
  /** Middle of the picture, half its height, and how high the camera is, against its distance. */
  cx: number;
  cy: number;
  rad: number;
  above: number;
}

const RED = FACTIONS.iron.color;
/** An empty picture. */
const NONE = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';

function openDesk() {
  const r = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
  r.setSize(128, 128);
  r.toneMapping = THREE.ACESFilmicToneMapping;
  r.toneMappingExposure = 1.25;
  const sc = new THREE.Scene();
  const sun = new THREE.DirectionalLight('#ffeccc', 3.4);
  sun.position.set(2.5, 4, 3.5);
  sc.add(sun, new THREE.HemisphereLight('#c4dcf2', '#7a6440', 1.7));
  return {
    r,
    sc,
    cam: new THREE.PerspectiveCamera(24, 1, 0.1, 60),
    mat: unitMaterial({}),
    dep: depthMaterial(),
  };
}

let desk: ReturnType<typeof openDesk> | null = null;
const icons: Record<string, string> = {};

function picture(
  key: string,
  color: string,
  model: () => ModelGeometry,
  pose: (B: THREE.Box3) => Pose,
): string {
  if (icons[key]) {
    return icons[key];
  }
  try {
    desk ||= openDesk();
  } catch {
    return (icons[key] = NONE); // no 3D graphics here: starting a battle says so
  }
  const { r, sc, cam, mat, dep } = desk;
  const g = model();
  const b = new Batch(g, mat, dep, sc, 1, false);
  const p = pose(g.boundingBox ?? new THREE.Box3());
  b.begin();
  b.add(0, 0, 0, p.yaw, 1, p.phase, p.move, 0, p.variant, col(color), 1e3, 1.5);
  b.end();
  const d = p.rad / Math.tan((12 * Math.PI) / 180);
  cam.position.set(p.cx, p.cy + d * p.above, d);
  cam.lookAt(p.cx, p.cy, p.cx * 0.5);
  const t = UNI.uTime.value;
  UNI.uTime.value = 1;
  r.render(sc, cam);
  UNI.uTime.value = t;
  b.dispose();
  const k = g.userData.skin;
  if (k) {
    k.tx.dispose();
    if (UNI.uSkin.value === k.tx) {
      UNI.uSkin.value = null;
    }
  }
  const url = r.domElement.toDataURL('image/png');
  if (!r.getContext().isContextLost()) {
    icons[key] = url;
  }
  return url;
}

export function unitIcon(type: UnitModel, color = RED): string {
  const { cat, domain: d } = unitOf(type) ?? {};
  const air = d === 'air';
  return picture(
    `u${type}${color}`,
    color,
    () => unitGeo(type),
    (B) => {
      const lo = Math.max(-0.2, B.min.y);
      const long = !air && d !== 'water' && B.max.z - B.min.z > 1.4; // too long to show whole: the front of it
      return {
        yaw: 0.75,
        phase: air ? 1.2 : 0.9,
        move: 0.55,
        variant: cat === 'villager' ? 3 : 0,
        // a flyer has its beak far in front, so its middle is not where it stands
        cx: long ? 0.18 * B.max.z : air ? (B.max.z + B.min.z) * 0.34 : 0,
        cy: long ? B.max.y * 0.6 : (B.max.y + lo) / 2,
        rad: long
          ? Math.max(0.7, B.max.y * 0.62)
          : Math.max((B.max.y - lo) * 0.56, (B.max.z - B.min.z) * 0.45),
        above: air ? 0.5 : 0.2,
      };
    },
  );
}

const still = { yaw: 0.7, phase: 0.9, move: 0, variant: 0, cx: 0 };

export function buildingIcon(type: BuildingId, color = RED, style: FactionId = 'iron'): string {
  return picture(
    `b${type}${color}${style}`,
    color,
    () => buildingGeo(type, style),
    (B) => {
      const lo = Math.max(-0.2, B.min.y);
      return {
        ...still,
        cy: (B.max.y + lo) / 2,
        rad: Math.max((B.max.y - lo) * 0.62, (B.max.x - B.min.x) * 0.66),
        above: 0.55,
      };
    },
  );
}

export function natureIcon(type: NatureModel): string {
  return picture(
    `n${type}`,
    RED,
    () => natureGeo(type, 0),
    (B) => {
      const lo = Math.max(-0.2, B.min.y);
      return {
        ...still,
        cy: (B.max.y + lo) / 2,
        rad: Math.max((B.max.y - lo) * 0.56, (B.max.z - B.min.z) * 0.4),
        above: 0.2,
      };
    },
  );
}
