import { landFor, World } from '@tyrants/sim';
import * as THREE from 'three';
import { expect, test } from 'vitest';
import { paintGround, paintWater } from '../src/view/ground.ts';
import { letGo } from '../src/view/let-go.ts';

test('the land of a battle that is over is given back, every piece of it', () => {
  const w = new World({
    map: 'isles',
    ...landFor('standard', 1),
    seed: 5,
    popCap: 100,
    players: [1, 2].map((i) => ({ name: `P${i}`, faction: 'iron', color: '#fff', ai: null })),
  });
  const land = new THREE.Group();
  land.add(paintGround(w, 'forest'));
  const water = paintWater(w, 'forest');
  if (water) {
    land.add(water);
  }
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
