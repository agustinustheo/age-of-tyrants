import type { BuildingId, Entity } from '@tyrants/sim';
import { BUILDINGS, World } from '@tyrants/sim';
import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import type { Range } from '../src/input/camera.ts';
import { nextZoom, pan, zoomTo, ZOOMS } from '../src/input/camera.ts';
import { glide, isNotch } from '../src/input/wheel.ts';
import { aimCamera, groundAt, screenAt } from '../src/view/camera.ts';
import { heightOf, HIDDEN, HIDDEN_WALL, hiddenShare } from '../src/view/hidden.ts';
import type { Shown } from '../src/view/picking.ts';
import { NEAR_MISS, nextUnder, under } from '../src/view/picking.ts';
import type { View } from '../src/view/view.ts';

const ALL: Range = [ZOOMS[0], ZOOMS[ZOOMS.length - 1]];
const world = () =>
  new World({
    map: 'plains',
    size: 60,
    seed: 3,
    players: [1, 2].map((i) => ({ name: `${i}`, faction: 'iron', color: '#fff', ai: null })),
  });

/** What the camera and the pointer need of a View. */
function eye(w: World, zoom = 1) {
  const v = {
    w: 1200,
    h: 800,
    zoom,
    tx: 30,
    tz: 30,
    shake: 0,
    cam: new THREE.OrthographicCamera(),
    shown: [] as Shown[],
    center(x: number, z: number) {
      v.tx = x;
      v.tz = z;
    },
    ground: (x: number, y: number) => groundAt(v as unknown as View, w, x, y),
  };
  return v as unknown as View;
}

describe('zoom', () => {
  test('steps go from one end to the other and stop there', () => {
    let z = ALL[0];
    const seen = [z];
    for (let i = 0; i < 20; i++) {
      z = nextZoom(z, 1, ALL);
      seen.push(z);
    }
    expect([...new Set(seen)]).toEqual([...ZOOMS]);
    expect(nextZoom(ALL[0], -1, ALL)).toBe(ALL[0]);
  });

  test('a step from between two steps goes to the next one, not past it', () => {
    expect(nextZoom(0.9, 1, ALL)).toBe(1);
    expect(nextZoom(0.9, -1, ALL)).toBe(0.75);
    expect(nextZoom(0.995, 1, ALL)).toBe(1.25); // as good as on it
    expect(nextZoom(1.6, 1, [0.35, 3])).toBe(2);
    expect(nextZoom(2.5, 1, [0.35, 3])).toBe(3);
  });

  test('what is under the pointer stays there, however often the zoom changes', () => {
    const v = eye(world());
    aimCamera(v);
    const at = [930, 170] as const;
    const spot = v.ground(...at);
    const y = 1.7;
    const before = screenAt(v, spot.x, y, spot.z);
    for (let i = 0; i < 400; i++) {
      zoomTo(v, v.zoom * (i % 40 < 20 ? 1.07 : 1 / 1.07), ...at, ALL);
      aimCamera(v);
    }
    zoomTo(v, 1, ...at, ALL);
    aimCamera(v);
    const after = screenAt(v, spot.x, y, spot.z);
    expect(Math.abs(after[0] - before[0])).toBeLessThan(1.5);
    expect(Math.abs(after[1] - before[1])).toBeLessThan(1.5);
  });

  test('it never leaves the range', () => {
    const v = eye(world());
    zoomTo(v, 99, 0, 0, ALL);
    expect(v.zoom).toBe(ALL[1]);
    zoomTo(v, 0, 0, 0, ALL);
    expect(v.zoom).toBe(ALL[0]);
  });

  test('the map moves by the same number of pixels at every zoom', () => {
    for (const z of ZOOMS) {
      const v = eye(world(), z);
      aimCamera(v);
      const [x, y] = screenAt(v, 30, 0, 30);
      pan(v, 40, 24);
      aimCamera(v);
      const [a, b] = screenAt(v, 30, 0, 30);
      expect(Math.abs(x - a - 40)).toBeLessThan(1.1);
      expect(Math.abs(y - b - 24)).toBeLessThan(1.1);
    }
  });
});

describe('wheel or fingers', () => {
  test('a mouse wheel is told from a trackpad', () => {
    expect(isNotch({ deltaY: 3, deltaMode: 1 })).toBe(true); // Firefox
    expect(isNotch({ deltaY: 100, deltaMode: 0, wheelDeltaY: -120 })).toBe(true); // Windows
    expect(isNotch({ deltaY: 4.000244140625, deltaMode: 0, wheelDeltaY: -12 }, 2)).toBe(true); // Mac
    expect(isNotch({ deltaY: 4.000244140625 * 11, deltaMode: 0, wheelDeltaY: -132 }, 2)).toBe(true);
    for (const d of [1, 2, 4, 8, 40, 44, 120]) {
      expect(isNotch({ deltaY: d, deltaMode: 0, wheelDeltaY: -3 * d }, 2)).toBe(false);
    }
    expect(isNotch({ deltaY: -1.73, deltaMode: 0, wheelDeltaY: 5 }, 2)).toBe(false);
    expect(isNotch({ deltaY: -1.65, deltaMode: 0, wheelDeltaY: 120 }, 2)).toBe(false); // a pinch
  });

  test('a glide there and back ends where it began, and one jolt does not jump', () => {
    expect(glide(37, false) * glide(-37, false)).toBeCloseTo(1, 12);
    expect(glide(300, false)).toBeLessThan(1.4);
    expect(glide(10, true)).toBeGreaterThan(glide(10, false));
  });
});

describe('what hides behind something', () => {
  const S = 28;
  /** An open field with a line of `front` along x, and something right behind it. */
  function behind(type: BuildingId, front: BuildingId = 'wall') {
    const w = world();
    for (const r of [...w.ress]) {
      w.removeRes(r);
    }
    w.map.hgt.fill(0);
    const size = BUILDINGS[front].w;
    for (let i = -4; i <= 4; i += size) {
      w.addBuilding(front, 1, S + i, S, true);
    }
    const b = w.addBuilding(type, 1, S, S - BUILDINGS[type].w, true);
    return hiddenShare(w, { id: b.id, x: b.x, z: b.z, r: b.w / 2, d: b.d / 2, h: heightOf(b) });
  }

  test('a low one is hidden, a tall one shows its top', () => {
    expect(behind('palisade')).toBeGreaterThanOrEqual(HIDDEN_WALL);
    expect(behind('house', 'castle')).toBeGreaterThanOrEqual(HIDDEN);
    expect(behind('tower')).toBe(0);
    expect(behind('gate')).toBe(0);
  });

  test('neighbours of the same kind do not hide each other', () => {
    expect(behind('wall')).toBe(0);
    expect(behind('house', 'house')).toBe(0);
  });
});

describe('what a click takes', () => {
  const thing = (id: number, k: 'u' | 'b' | 'r'): Entity => ({ id, k }) as unknown as Entity;
  const box = (e: Entity, x: number, z: number, k: number, r = 0.5, h = 1): Shown => ({
    e,
    k,
    x,
    y: 0,
    z,
    r,
    d: r,
    h,
  });
  const ids = (L: Entity[]) => L.map((e) => e.id);
  function look(zoom: number, ...shown: Shown[]) {
    const v = eye(world(), zoom);
    v.shown.push(...shown);
    aimCamera(v);
    return v;
  }

  test('units first, then a site behind a wall, then the wall', () => {
    const v = look(
      1,
      box(thing(1, 'b'), 31, 31, 1, 0.5, 1.5),
      box(thing(2, 'b'), 30, 30, 0.8),
      box(thing(3, 'u'), 29.6, 29.6, 0),
    );
    const at = screenAt(v, 30, 0.5, 30);
    expect(ids(under(v, ...at))).toEqual([3, 2, 1]);
  });

  test('every click at the same spot takes the next one, and then the first again', () => {
    const all = [thing(5, 'b'), thing(6, 'b'), thing(7, 'r')];
    const next = (...sel: number[]) => nextUnder(all, new Set(sel))?.id;
    expect([next(), next(5), next(6), next(7), next(99), next(5, 6)]).toEqual([5, 6, 7, 5, 5, 5]);
    expect(nextUnder([], new Set())).toBeNull();
  });

  test('beside a unit the closest one counts, by the same pixels at every zoom', () => {
    for (const zoom of ZOOMS) {
      const v = look(zoom, box(thing(1, 'u'), 30, 30, 0, 0.2, 0.9));
      const [x, y] = screenAt(v, 30, 0.45, 30);
      const edge = 0.2 * Math.SQRT2 * 56 * zoom;
      expect(ids(under(v, x + edge + 6, y, NEAR_MISS))).toEqual([1]);
      expect(ids(under(v, x + edge + 6, y))).toEqual([]);
      expect(ids(under(v, x + edge + 40, y, NEAR_MISS))).toEqual([]);
    }
    const v = look(0.25, box(thing(1, 'u'), 30, 30, 0, 0.2), box(thing(2, 'u'), 31, 29, 0, 0.2));
    const [x, y] = screenAt(v, 30.8, 0.5, 29.2);
    expect(under(v, x, y, NEAR_MISS)[0].id).toBe(2);
  });

  test('from far away a unit beside a tree is not lost to the tree', () => {
    const shown = [box(thing(1, 'r'), 30, 30, 1, 0.3, 1.6), box(thing(2, 'u'), 30.6, 29.4, 0, 0.2)];
    const first = (zoom: number) => {
      const v = look(zoom, ...shown);
      return under(v, ...screenAt(v, 30, 0.5, 30), NEAR_MISS)[0].id;
    };
    expect(first(0.25)).toBe(2);
    expect(first(1)).toBe(1);
  });
});
