import { UNIT_MODELS, unitGeo, unitOf } from '@tyrants/models';
import { landFor, UNITS, World } from '@tyrants/sim';
import * as THREE from 'three';
import { expect, test } from 'vitest';
import { Fog } from '../src/view/fog.ts';
import { paintGround, paintWater } from '../src/view/ground.ts';
import { letGo } from '../src/view/let-go.ts';
import { DIRS, WALK, ATK, DIE } from '../src/view/sprites/frames.ts';
import type { Frame } from '../src/view/sprites/pack.ts';
import { fitsTex, measure, pack } from '../src/view/sprites/pack.ts';

test('the land of a battle that is over is given back, every piece of it', () => {
  const w = new World({
    map: 'isles',
    ...landFor('standard', 1),
    seed: 5,
    popCap: 100,
    players: [1, 2].map((i) => ({ name: `P${i}`, faction: 'iron', color: '#fff', ai: null })),
  });
  const land = new THREE.Group();
  const ground = paintGround(w, 'forest');
  land.add(ground);
  const water = paintWater(w, 'forest');
  if (water) {
    land.add(water);
  }
  const indices = new Set<THREE.BufferAttribute>();
  ground.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      const idx = (o.geometry as THREE.BufferGeometry).getIndex();
      expect(idx?.array).toBeInstanceOf(Uint16Array);
      if (idx) indices.add(idx);
    }
  });
  // full pieces and edge strips share at most 4 cached Uint16 index buffers
  expect(indices.size).toBeLessThanOrEqual(4);
  let pieces = 0;
  let gone = 0;
  land.traverse((o) => {
    if (o instanceof THREE.Mesh) {
      pieces++;
      (o.geometry as THREE.BufferGeometry).addEventListener('dispose', () => gone++);
    }
  });
  letGo(land);
  expect(water).not.toBeNull();
  expect(pieces).toBeGreaterThan(4);
  expect(gone).toBe(pieces);
});

test('every unit sheet fits a 4096 GPU limit either whole or split per direction', () => {
  const maxTex = 4096;
  const maxW = Math.min(4096, maxTex >> 1);
  for (const type of UNIT_MODELS) {
    const known = unitOf(type);
    const d = known ?? UNITS.villager;
    const air = d.domain === 'air';
    const sea = d.domain === 'water';
    const g = unitGeo(type);
    const makeFrames = (only?: number) => {
      const fr: Frame[] = [];
      for (let k = only ?? 0; k < (only === undefined ? DIRS : only + 1); k++) {
        const yaw = (k * Math.PI) / 4;
        const rest = fr.length;
        const calm = d.volley || !known ? { as: rest } : {};
        fr.push({ yaw, phase: air ? 0.6 : 0, time: 0.4 });
        for (let i = 0; i < WALK; i++) fr.push({ yaw, phase: (i / WALK) * 6.2832, move: 1 });
        for (let i = 0; i < ATK; i++)
          fr.push({ yaw, ...calm, atk: (i + 0.5) / ATK, phase: air ? (i / ATK) * 6.2832 : 0 });
        for (let i = 1; i <= DIE; i++)
          fr.push({
            yaw,
            roll: (sea ? 0.4 : 1.45) * (i / DIE),
            y: sea ? -0.12 * i : d.r * 0.32 * (i / DIE),
          });
      }
      return fr;
    };
    const opts = { shadow: !air && !sea, flap: air, margin: air ? 0.4 : d.r > 0.5 ? 0.3 : 0.22 };
    const fullFr = makeFrames();
    const full = pack(fullFr, measure([g], fullFr, opts), maxW);
    if (!fitsTex(full, maxTex)) {
      for (let dir = 0; dir < DIRS; dir++) {
        const dirFr = makeFrames(dir);
        const one = pack(dirFr, measure([g], dirFr, opts), maxW);
        expect(fitsTex(one, maxTex), `${type} dir ${dir} (${one.W}x${one.H})`).toBe(true);
      }
    }
  }
});

test('fog work list matches full fade on odd maps, ticks, reveal and player switches', () => {
  const w = new World({
    map: 'plains',
    size: 97,
    seed: 3,
    popCap: 100,
    players: [1, 2].map((i) => ({ name: `P${i}`, faction: 'iron', color: '#fff', ai: null })),
  });
  const inc = new Fog(w.N);
  const ref = new Fog(w.N);
  const raw = (f: Fog) => f as unknown as { a: Uint8Array; t: THREE.DataTexture };
  expect(raw(inc).t.format).toBe(THREE.RGFormat);
  expect(raw(inc).t.unpackAlignment).toBe(1);
  // Same tick repeated (uses active list), then tick change, reveal toggle, and player switch
  for (const [pid, all, k, tick] of [
    [1, false, 0.25, 0],
    [1, false, 0.25, 0],
    [1, false, 0.25, 0],
    [1, false, 0.25, 1],
    [1, true, 0.3, 1],
    [1, true, 0.3, 1],
    [2, false, 0.4, 1],
    [2, false, 0.4, 2],
  ] as const) {
    inc.update(w.players[pid], all, k, tick);
    ref.update(w.players[pid], all, k, -1);
    expect(raw(inc).a).toEqual(raw(ref).a);
  }
  inc.dispose();
  ref.dispose();
});
